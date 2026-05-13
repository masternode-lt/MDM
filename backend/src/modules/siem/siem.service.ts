import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { EnvService } from '../../config/env.validation';
import { EncryptionService } from '../encryption/encryption.service';
import { TenantContextService } from '../tenant-context/tenant-context.service';
import { SECURITY_EVENT_ACTIONS, AuditAction } from '../audit/enums/audit-action.enum';
import {
  AuditEvent,
  ISiemAdapter,
  TestConnectionResult,
} from './siem.interface';
import {
  MockSentinelAdapter,
  RealSentinelAdapter,
  SentinelAdapterConfig,
} from './adapters/sentinel.adapter';
import { NoopSiemAdapter } from './adapters/noop.adapter';
import { SentinelConfigDto } from './dto/sentinel-config.dto';

/**
 * Multi-adapter SIEM forwarding orchestrator (ADR — sub-agent A užduotis).
 *
 * Atsakomybės:
 *  - Skaityti `tenant_<slug>.siem_configs` ir instancijuoti aktyvius adapter'ius
 *  - Persiųsti `AuditEvent`'ą per `audit-forward` BullMQ eilę (fire-and-forget
 *    iš `AuditService.log()`)
 *  - Atlikti `testConnection()` ant pasirinkto adapter'io
 *  - Saugoti / atnaujinti / pašalinti per-tenant SIEM konfigūracijas
 *    (su `clientSecret` šifravimu per `EncryptionService`)
 *
 * Adapter'iai grąžinami `Promise.allSettled()` pagrindu — vienas SIEM nukrenta,
 * kitas veikia.
 *
 * Sub-agent B'ui (FortiSIEM): į `getAdaptersForTenant()` reikės pridėti
 * `case 'fortisiem'` šaką pagal tą patį patterną kaip Sentinel.
 */
@Injectable()
export class SiemService {
  private readonly logger = new Logger(SiemService.name);

  constructor(
    @InjectQueue('audit-forward') private readonly queue: Queue,
    private readonly env: EnvService,
    private readonly encryption: EncryptionService,
    private readonly tenantContext: TenantContextService,
  ) {}

  /**
   * Fire-and-forget įvykio persiuntimas į SIEM eilę.
   * Kviečiamas iš `AuditService.log()` po sėkmingo DB insert'o.
   *
   * NEMETAM exception'ų — net jei BullMQ down, audit DB jau įrašytas.
   */
  async enqueueForward(tenantSlug: string | null, event: AuditEvent): Promise<void> {
    try {
      await this.queue.add(
        'forward',
        { tenantSlug, event },
        {
          attempts: 5,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 5000 },
        },
      );
    } catch (err) {
      // BullMQ neveikimas neturi nutraukti pagrindinio flow'o
      this.logger.error(
        `Nepavyko įdėti į „audit-forward" eilę: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  /**
   * Helper'is — `AuditLogInput` paverčia į `AuditEvent` (SIEM-friendly forma).
   * Naudojama iš `AuditService` kviečiant `enqueueForward`.
   */
  static buildEvent(input: {
    eventId: string;
    timestamp: Date;
    tenantSlug: string | null;
    actorUserId: string | null;
    actorEmail: string | null;
    action: string;
    resourceType: string;
    resourceId: string | null;
    beforeJson: Record<string, unknown> | null;
    afterJson: Record<string, unknown> | null;
    ip: string | null;
    userAgent: string | null;
    success: boolean;
    errorMessage: string | null;
    category: 'STANDARD' | 'SECURITY_EVENT';
  }): AuditEvent {
    return {
      eventId: input.eventId,
      timestamp: input.timestamp.toISOString(),
      tenantId: input.tenantSlug,
      actorUserId: input.actorUserId,
      actorEmail: input.actorEmail,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      beforeJson: input.beforeJson,
      afterJson: input.afterJson,
      ipAddress: input.ip,
      userAgent: input.userAgent,
      success: input.success,
      errorMessage: input.errorMessage,
      category: input.category,
      severity: SiemService.computeSeverity(input.action, input.category, input.success),
    };
  }

  /**
   * Severity heuristikos pagal AuditAction. SOC analitikai filtruos pagal tai.
   * - `Critical` — pavojingiausi (privilege escalation, tenant delete, WORM violation)
   * - `High` — saugumo įvykiai (MFA disabled, account locked, brute-force)
   * - `Medium` — neįprasti veiksmai (wipe, policy delete)
   * - `Low` — sėkmingi standartiniai veiksmai, jei `success=false`
   * - `Informational` — sėkmingi standartiniai veiksmai
   */
  private static computeSeverity(
    action: string,
    category: 'STANDARD' | 'SECURITY_EVENT',
    success: boolean,
  ): 'Informational' | 'Low' | 'Medium' | 'High' | 'Critical' {
    const critical: string[] = [
      AuditAction.PRIVILEGE_ESCALATION,
      AuditAction.CROSS_TENANT_ATTEMPT,
      AuditAction.WORM_VIOLATION_ATTEMPT,
      AuditAction.TENANT_DELETED,
    ];
    const high: string[] = [
      AuditAction.MFA_DISABLED,
      AuditAction.ACCOUNT_LOCKED,
      AuditAction.USER_ROLE_CHANGED,
    ];
    const medium: string[] = [
      AuditAction.DEVICE_COMMAND_ISSUED, // jei WIPE/RESET_PASSWORD — kontekstas reikalingas
      AuditAction.POLICY_DELETED,
      AuditAction.AUDIT_EXPORTED,
    ];

    if (critical.includes(action)) return 'Critical';
    if (high.includes(action)) return 'High';
    if (medium.includes(action)) return 'Medium';
    if (category === 'SECURITY_EVENT') return 'High';
    if (SECURITY_EVENT_ACTIONS.includes(action as AuditAction)) return 'High';
    if (!success) return 'Low';
    return 'Informational';
  }

  /**
   * Skaito tenant'o (arba `platform`) `siem_configs` ir instancijuoja
   * adapter'ius. Jei nieko nesukonfigūruota — grąžinama `[NoopSiemAdapter]`.
   *
   * `platform` lygmens įvykiams (be tenant'o) — naudojama platformos default
   * konfigūracija iš ENV (jei ji yra).
   */
  async getAdaptersForTenant(tenantSlug: string | null): Promise<ISiemAdapter[]> {
    const adapters: ISiemAdapter[] = [];

    if (tenantSlug) {
      try {
        const rows = await this.loadConfigsForTenant(tenantSlug);
        for (const row of rows) {
          if (!row.isActive) continue;
          const adapter = await this.buildAdapter(row.adapterName, row.config);
          if (adapter) adapters.push(adapter);
        }
      } catch (err) {
        this.logger.warn(
          `Nepavyko skaityti tenant ${tenantSlug} SIEM konfigų: ${err instanceof Error ? err.message : err}`,
        );
      }
    } else {
      // Platformos lygmuo — bandom ENV-based default Sentinel adapter'į
      const envAdapter = this.buildSentinelFromEnv();
      if (envAdapter) adapters.push(envAdapter);
    }

    if (adapters.length === 0) {
      adapters.push(new NoopSiemAdapter());
    }
    return adapters;
  }

  /**
   * Testuoja konkretaus adapter'io ryšį tenant'o kontekste.
   * Atnaujina `last_test_at`, `last_test_success`, `last_test_message`.
   */
  async testConnection(
    tenantSlug: string,
    adapterName: 'sentinel' | 'fortisiem',
  ): Promise<TestConnectionResult> {
    const rows = await this.loadConfigsForTenant(tenantSlug);
    const row = rows.find((r) => r.adapterName === adapterName);
    if (!row) {
      throw new NotFoundException(
        `Tenant'ui „${tenantSlug}" nerasta „${adapterName}" SIEM konfigūracija`,
      );
    }

    const adapter = await this.buildAdapter(row.adapterName, row.config);
    if (!adapter) {
      return {
        success: false,
        message: `Adapter'is „${adapterName}" nepavyko inicializuoti`,
        latencyMs: 0,
        adapterName,
      };
    }

    const result = await adapter.testConnection();
    // Įrašom rezultatą atgal į DB
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    await this.tenantContext.runWithSchema(schema, async (em) => {
      await em.query(
        `UPDATE "${schema}".siem_configs
         SET last_test_at = NOW(),
             last_test_success = $1,
             last_test_message = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [result.success, result.message, row.id],
      );
    });
    return result;
  }

  /**
   * Įrašo arba atnaujina Sentinel konfigūraciją tenant'ui.
   * `clientSecret` šifruojamas per `EncryptionService` prieš įrašant į DB.
   */
  async upsertSentinelConfig(tenantSlug: string, dto: SentinelConfigDto): Promise<{ id: string }> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);

    const stored: SentinelAdapterConfig = {
      tenantId: dto.tenantId,
      clientId: dto.clientId,
      clientSecret: dto.clientSecret, // bus šifruojamas žemiau
      dceEndpoint: dto.dceEndpoint,
      dcrImmutableId: dto.dcrImmutableId,
      streamName: dto.streamName ?? 'Custom-MDM_AuditLog_CL',
      batchSize: this.env.getNumber('SENTINEL_BATCH_SIZE', 100),
    };
    const encryptedConfig = this.encryption.encrypt(JSON.stringify(stored));
    const isActive = dto.isActive ?? true;

    return this.tenantContext.runWithSchema(schema, async (em) => {
      const existing = await em.query(
        `SELECT id FROM "${schema}".siem_configs WHERE adapter_name = $1 LIMIT 1`,
        ['sentinel'],
      );
      if (existing.length > 0) {
        await em.query(
          `UPDATE "${schema}".siem_configs
           SET config = $1, is_active = $2, updated_at = NOW()
           WHERE id = $3`,
          [encryptedConfig, isActive, existing[0].id],
        );
        return { id: existing[0].id as string };
      }
      const inserted = await em.query(
        `INSERT INTO "${schema}".siem_configs (adapter_name, config, is_active)
         VALUES ($1, $2, $3) RETURNING id`,
        ['sentinel', encryptedConfig, isActive],
      );
      return { id: inserted[0].id as string };
    });
  }

  /**
   * Grąžina tenant'o SIEM konfigūracijas (BE clientSecret — saugumas).
   * Naudojama UI'jui rodyti list'ą.
   */
  async listConfigsForUi(tenantSlug: string): Promise<Array<{
    id: string;
    adapterName: string;
    isActive: boolean;
    lastTestAt: Date | null;
    lastTestSuccess: boolean | null;
    lastTestMessage: string | null;
    publicConfig: Record<string, unknown>;
  }>> {
    const rows = await this.loadConfigsForTenant(tenantSlug);
    return rows.map((row) => {
      // Sanitize'inam — paslepiam clientSecret
      const publicConfig: Record<string, unknown> = { ...row.config };
      if ('clientSecret' in publicConfig) {
        publicConfig.clientSecret = '***';
      }
      return {
        id: row.id,
        adapterName: row.adapterName,
        isActive: row.isActive,
        lastTestAt: row.lastTestAt,
        lastTestSuccess: row.lastTestSuccess,
        lastTestMessage: row.lastTestMessage,
        publicConfig,
      };
    });
  }

  /**
   * Įrašo SIEM forward'inimo batch'o rezultatą į `siem_forward_log`.
   * Kviečiama iš `AuditForwardProcessor` po kiekvieno batch'o.
   */
  async logForwardBatch(
    tenantSlug: string | null,
    adapterName: 'sentinel' | 'fortisiem' | 'noop',
    eventCount: number,
    successCount: number,
    failureCount: number,
    batchId: string,
    latencyMs: number,
    errorMessage: string | null,
  ): Promise<void> {
    try {
      if (tenantSlug) {
        const schema = TenantContextService.schemaFromSlug(tenantSlug);
        await this.tenantContext.runWithSchema(schema, async (em) => {
          await em.query(
            `INSERT INTO "${schema}".siem_forward_log
             (adapter_name, event_count, success_count, failure_count, batch_id, latency_ms, error_message)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [adapterName, eventCount, successCount, failureCount, batchId, latencyMs, errorMessage],
          );
        });
      } else {
        // Platformos lygmuo — TODO: pridėti `public.platform_siem_forward_log` jei reiks.
        // Kol kas tik log'as.
        this.logger.log(
          `[PLATFORM] SIEM forward (${adapterName}): ` +
            `${successCount}/${eventCount} OK, ${failureCount} FAIL, ${latencyMs} ms`,
        );
      }
    } catch (err) {
      this.logger.error(
        `Nepavyko įrašyti siem_forward_log: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  /**
   * Manualinis flush'as — užforce'ina visus eilėje esančius įvykius pradėti
   * apdorojimą iš karto (jei eilė buvo paused). Naudoja BullMQ `resume`.
   */
  async manualFlush(): Promise<{ pending: number; resumed: boolean }> {
    const counts = await this.queue.getJobCounts('waiting', 'delayed', 'active');
    const pending = (counts.waiting ?? 0) + (counts.delayed ?? 0) + (counts.active ?? 0);
    try {
      await this.queue.resume();
      return { pending, resumed: true };
    } catch {
      return { pending, resumed: false };
    }
  }

  // ============================================================================
  // Privatūs helper'iai
  // ============================================================================

  private async loadConfigsForTenant(tenantSlug: string): Promise<Array<{
    id: string;
    adapterName: 'sentinel' | 'fortisiem';
    config: Record<string, unknown>;
    isActive: boolean;
    lastTestAt: Date | null;
    lastTestSuccess: boolean | null;
    lastTestMessage: string | null;
  }>> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    return this.tenantContext.runWithSchema(schema, async (em) => {
      const rows = (await em.query(
        `SELECT id, adapter_name, config, is_active, last_test_at, last_test_success, last_test_message
         FROM "${schema}".siem_configs`,
      )) as Array<{
        id: string;
        adapter_name: 'sentinel' | 'fortisiem';
        config: string;
        is_active: boolean;
        last_test_at: Date | null;
        last_test_success: boolean | null;
        last_test_message: string | null;
      }>;
      return rows.map((r) => {
        let parsed: Record<string, unknown> = {};
        try {
          const plaintext = this.encryption.decrypt(r.config);
          parsed = JSON.parse(plaintext) as Record<string, unknown>;
        } catch (err) {
          this.logger.error(
            `Nepavyko dešifruoti siem_configs.id=${r.id}: ${err instanceof Error ? err.message : err}`,
          );
        }
        return {
          id: r.id,
          adapterName: r.adapter_name,
          config: parsed,
          isActive: r.is_active,
          lastTestAt: r.last_test_at,
          lastTestSuccess: r.last_test_success,
          lastTestMessage: r.last_test_message,
        };
      });
    });
  }

  private async buildAdapter(
    name: 'sentinel' | 'fortisiem',
    config: Record<string, unknown>,
  ): Promise<ISiemAdapter | null> {
    if (name === 'sentinel') {
      const mode = this.env.get<string>('SENTINEL_MODE') ?? 'mock';
      if (mode === 'disabled') return null;
      const cfg: SentinelAdapterConfig = {
        tenantId: String(config.tenantId ?? ''),
        clientId: String(config.clientId ?? ''),
        clientSecret: String(config.clientSecret ?? ''),
        dceEndpoint: String(config.dceEndpoint ?? ''),
        dcrImmutableId: String(config.dcrImmutableId ?? ''),
        streamName: String(config.streamName ?? 'Custom-MDM_AuditLog_CL'),
        batchSize: this.env.getNumber('SENTINEL_BATCH_SIZE', 100),
      };
      return mode === 'production'
        ? new RealSentinelAdapter(cfg)
        : new MockSentinelAdapter(cfg);
    }
    // TODO(sub-agent-B): pridėti `if (name === 'fortisiem') { ... }` šaką —
    // analogiška Sentinel pattern'ui, su `FORTISIEM_MODE` env.
    this.logger.warn(`Adapter'is „${name}" dar nepalaikomas (FortiSIEM = sub-agent B užduotis)`);
    return null;
  }

  /**
   * Platformos lygmens Sentinel adapter'is iš ENV (be tenant config'o).
   * Naudojama tik kai `SUPER_ADMIN` veiksmas vyksta be tenant'o konteksto.
   */
  private buildSentinelFromEnv(): ISiemAdapter | null {
    const mode = this.env.get<string>('SENTINEL_MODE') ?? 'mock';
    if (mode === 'disabled') return null;

    const dceEndpoint = this.env.get<string>('SENTINEL_DCE_ENDPOINT');
    const dcrImmutableId = this.env.get<string>('SENTINEL_DCR_IMMUTABLE_ID');
    const tenantId = this.env.get<string>('SENTINEL_TENANT_ID');
    const clientId = this.env.get<string>('SENTINEL_CLIENT_ID');
    const clientSecret = this.env.get<string>('SENTINEL_CLIENT_SECRET');

    if (mode === 'production') {
      if (!dceEndpoint || !dcrImmutableId || !tenantId || !clientId || !clientSecret) {
        this.logger.warn(
          'SENTINEL_MODE=production, bet trūksta DCE/DCR/credentials env reikšmių — naudosim noop',
        );
        return null;
      }
    }

    const cfg: SentinelAdapterConfig = {
      tenantId: tenantId ?? 'mock-tenant',
      clientId: clientId ?? 'mock-client',
      clientSecret: clientSecret ?? 'mock-secret',
      dceEndpoint: dceEndpoint ?? 'https://mock.westeurope.ingest.monitor.azure.com',
      dcrImmutableId: dcrImmutableId ?? 'dcr-00000000000000000000000000000000',
      streamName: this.env.get<string>('SENTINEL_STREAM_NAME') ?? 'Custom-MDM_AuditLog_CL',
      batchSize: this.env.getNumber('SENTINEL_BATCH_SIZE', 100),
    };
    return mode === 'production'
      ? new RealSentinelAdapter(cfg)
      : new MockSentinelAdapter(cfg);
  }
}
