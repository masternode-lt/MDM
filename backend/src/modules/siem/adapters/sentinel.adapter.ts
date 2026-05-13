import { Injectable, Logger } from '@nestjs/common';
import {
  AuditEvent,
  ForwardResult,
  ISiemAdapter,
  TestConnectionResult,
} from './siem-adapter.interface';

/**
 * Microsoft Sentinel adapter'is — pirminis LKT SIEM (LKT turi Azure Sentinel
 * licenciją).
 *
 * Šis failas turi DVI implementacijas viename — `MockSentinelAdapter` ir
 * `RealSentinelAdapter` — pasirenkamos pagal `SENTINEL_MODE` env:
 *  - `mock` — logina į konsolę kas BŪTŲ išsiųsta į Sentinel (formato debug'as)
 *  - `production` — siunčia per `LogsIngestionClient` (`@azure/monitor-ingestion`)
 *  - `disabled` — adapter'is netgi neinstancijuojamas (`SiemService` jį praleidžia)
 *
 * Naudoja Logs Ingestion API (modernus, ne legacy HTTP Data Collector API).
 * Autentifikacija per Entra ID Service Principal su `Monitoring Metrics Publisher`
 * role'ė ant DCR'o.
 *
 * Detalus setup'as Azure pusėje — `docs/sentinel-setup.md`.
 */

export interface SentinelAdapterConfig {
  /** Entra ID tenant'as (GUID) */
  tenantId: string;
  /** Service Principal client ID (GUID) */
  clientId: string;
  /** Service Principal client secret (jau dešifruotas iš DB) */
  clientSecret: string;
  /** DCE endpoint — `https://xxx.region.ingest.monitor.azure.com` */
  dceEndpoint: string;
  /** DCR immutable ID — `dcr-xxxxxxxxxxxx` */
  dcrImmutableId: string;
  /** Stream name DCR'e — `Custom-MDM_AuditLog_CL` */
  streamName: string;
  /** Max batch size (default 100). Logs Ingestion limit'as — 1 MB ir 500 įrašų */
  batchSize: number;
}

/**
 * Sentinel payload įrašo struktūra (atitinka DCR schemą `MDM_AuditLog_CL`).
 * Žiūrėk `docs/sentinel-setup.md` lentelės schema'ą.
 */
interface SentinelLogRecord {
  TimeGenerated: string;
  TenantId: string;
  ActorUserId: string;
  ActorEmail: string;
  Action: string;
  ResourceType: string;
  ResourceId: string;
  BeforeJson: Record<string, unknown> | null;
  AfterJson: Record<string, unknown> | null;
  IpAddress: string;
  UserAgent: string;
  Success: boolean;
  ErrorMessage: string;
  Category: string;
  Severity: string;
}

/**
 * AuditEvent -> Sentinel DCR įrašo mapping'as.
 * Eksportuotas testavimui (sub-agent B taip pat naudos panašų mapping'ą).
 */
export function mapToSentinelRecord(event: AuditEvent): SentinelLogRecord {
  return {
    TimeGenerated: event.timestamp,
    TenantId: event.tenantId ?? '',
    ActorUserId: event.actorUserId ?? '',
    ActorEmail: event.actorEmail ?? '',
    Action: event.action,
    ResourceType: event.resourceType,
    ResourceId: event.resourceId ?? '',
    BeforeJson: event.beforeJson,
    AfterJson: event.afterJson,
    IpAddress: event.ipAddress ?? '',
    UserAgent: event.userAgent ?? '',
    Success: event.success,
    ErrorMessage: event.errorMessage ?? '',
    Category: event.category,
    Severity: event.severity,
  };
}

// ===========================================================================
// MOCK implementacija — naudojama dev/test/staging
// ===========================================================================

@Injectable()
export class MockSentinelAdapter implements ISiemAdapter {
  private readonly logger = new Logger(MockSentinelAdapter.name);

  constructor(private readonly config: SentinelAdapterConfig) {}

  getName(): 'sentinel' {
    return 'sentinel';
  }

  async testConnection(): Promise<TestConnectionResult> {
    this.logger.log(
      `[MOCK SENTINEL] testConnection — DCE=${this.config.dceEndpoint}, ` +
        `DCR=${this.config.dcrImmutableId}, stream=${this.config.streamName}`,
    );
    // Imituojam 50–150 ms latency
    const start = Date.now();
    await new Promise((res) => setTimeout(res, 50 + Math.floor(Math.random() * 100)));
    return {
      success: true,
      message: 'Mock Sentinel adapter\'is — ryšys imituojamas (jokio realaus HTTP siuntimo)',
      latencyMs: Date.now() - start,
      adapterName: 'sentinel',
    };
  }

  async forwardEvents(events: AuditEvent[]): Promise<ForwardResult> {
    const start = Date.now();
    const records = events.map(mapToSentinelRecord);
    const payloadSize = Buffer.byteLength(JSON.stringify(records), 'utf8');

    // Logina TIKSLŲ payload'ą formatui — kad development'e galėtume įsitikinti,
    // jog DCR schemos field'ai sutampa.
    this.logger.log(
      `[MOCK SENTINEL] forwardEvents: ${records.length} įraš., ${payloadSize} baitų\n` +
        `  POST ${this.config.dceEndpoint}/dataCollectionRules/${this.config.dcrImmutableId}` +
        `/streams/${this.config.streamName}?api-version=2023-01-01\n` +
        `  Authorization: Bearer <token-iš-${this.config.tenantId}:${this.config.clientId}>\n` +
        `  Payload (truncated): ${JSON.stringify(records[0] ?? null).slice(0, 200)}...`,
    );

    return {
      successCount: records.length,
      failureCount: 0,
      errors: [],
      latencyMs: Date.now() - start,
      adapterName: 'sentinel',
    };
  }
}

// ===========================================================================
// REAL implementacija — naudojama production'e
// ===========================================================================

/**
 * Realus Sentinel adapter'is per `@azure/monitor-ingestion`.
 *
 * Sąmoningai naudojam dynamic `require()` paketams — kad development'e
 * (mock režime) Azure paketo nereiktų instaliuoti. Production'e — paketai
 * privalo būti instaliuoti per `npm install @azure/identity @azure/monitor-ingestion`.
 */
@Injectable()
export class RealSentinelAdapter implements ISiemAdapter {
  private readonly logger = new Logger(RealSentinelAdapter.name);
  // any tipas — kad TS strict neskųstųsi, kai @azure paketai neinstaliuoti dev'e
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any | null = null;

  constructor(private readonly config: SentinelAdapterConfig) {}

  getName(): 'sentinel' {
    return 'sentinel';
  }

  /**
   * Lazy initializacija — sukurią `LogsIngestionClient` tik kai reikia
   * (kad mock režime neimportuotų `@azure/*` paketų).
   */
  private async getClient(): Promise<unknown> {
    if (this.client) return this.client;
    try {
      // Dynamic import — neimportuojam Azure SDK mock'iniam keliui
      // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
      const { ClientSecretCredential } = require('@azure/identity');
      // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
      const { LogsIngestionClient } = require('@azure/monitor-ingestion');

      const credential = new ClientSecretCredential(
        this.config.tenantId,
        this.config.clientId,
        this.config.clientSecret,
      );
      this.client = new LogsIngestionClient(this.config.dceEndpoint, credential);
      return this.client;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Nepavyko inicializuoti Sentinel kliento (ar instaliuoti @azure/identity ir @azure/monitor-ingestion paketai?): ${msg}`,
      );
    }
  }

  async testConnection(): Promise<TestConnectionResult> {
    const start = Date.now();
    try {
      const client = (await this.getClient()) as {
        upload: (
          ruleId: string,
          streamName: string,
          logs: unknown[],
          opts?: Record<string, unknown>,
        ) => Promise<unknown>;
      };

      // Bandom išsiųsti vieną "ping" įrašą — Sentinel'e jis bus tikras eilutė,
      // bet su `Action=SIEM_TEST_CONNECTION`, kad SOC galėtų filtruoti.
      const pingRecord: SentinelLogRecord = {
        TimeGenerated: new Date().toISOString(),
        TenantId: 'platform',
        ActorUserId: '',
        ActorEmail: '',
        Action: 'SIEM_TEST_CONNECTION',
        ResourceType: 'siem_test',
        ResourceId: '',
        BeforeJson: null,
        AfterJson: { note: 'Sentinel connection test from MDM backend' },
        IpAddress: '',
        UserAgent: 'MDM-Backend/SIEM-Test',
        Success: true,
        ErrorMessage: '',
        Category: 'STANDARD',
        Severity: 'Informational',
      };

      await client.upload(this.config.dcrImmutableId, this.config.streamName, [pingRecord]);

      const latencyMs = Date.now() - start;
      this.logger.log(`Sentinel testConnection PASS (${latencyMs} ms)`);
      return {
        success: true,
        message: `Sėkmingai prisijungta prie Sentinel DCE (${this.config.dceEndpoint})`,
        latencyMs,
        adapterName: 'sentinel',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Sentinel testConnection FAIL: ${msg}`);
      return {
        success: false,
        message: `Sentinel ryšio klaida: ${msg}`,
        latencyMs: Date.now() - start,
        adapterName: 'sentinel',
      };
    }
  }

  async forwardEvents(events: AuditEvent[]): Promise<ForwardResult> {
    const start = Date.now();
    if (events.length === 0) {
      return {
        successCount: 0,
        failureCount: 0,
        errors: [],
        latencyMs: 0,
        adapterName: 'sentinel',
      };
    }

    const records = events.map(mapToSentinelRecord);

    try {
      const client = (await this.getClient()) as {
        upload: (
          ruleId: string,
          streamName: string,
          logs: unknown[],
          opts?: Record<string, unknown>,
        ) => Promise<unknown>;
      };

      // `upload()` automatiškai dalina į chunk'us pagal 1 MB limit'ą,
      // bet mes papildomai limit'uojam pagal `batchSize` (config'as).
      // Plus pasiekiam SDK chunking'ą — koncurency 1 (paeiliui, kad nebūtų
      // rate-limit'inami DCR throughput'o).
      // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
      const { isAggregateLogsUploadError } = require('@azure/monitor-ingestion');

      try {
        await client.upload(this.config.dcrImmutableId, this.config.streamName, records, {
          maxConcurrency: 1,
        });
        return {
          successCount: records.length,
          failureCount: 0,
          errors: [],
          latencyMs: Date.now() - start,
          adapterName: 'sentinel',
        };
      } catch (uploadErr) {
        // SDK `upload()` meta `AggregateLogsUploadError` kai dalis chunks'ų nepavyko
        if (isAggregateLogsUploadError(uploadErr)) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const aggregate = uploadErr as { errors: Array<{ cause: any; failedLogs: SentinelLogRecord[] }> };
          let failureCount = 0;
          const errors: Array<{ eventId: string; error: string }> = [];
          for (const sub of aggregate.errors) {
            const causeMsg =
              sub.cause instanceof Error ? sub.cause.message : JSON.stringify(sub.cause);
            failureCount += sub.failedLogs.length;
            for (const failed of sub.failedLogs.slice(0, 50 - errors.length)) {
              // SentinelLogRecord neturi eventId — naudojam time+action kaip surrogate'ą
              errors.push({
                eventId: `${failed.TimeGenerated}|${failed.Action}|${failed.ResourceId}`,
                error: causeMsg,
              });
              if (errors.length >= 50) break;
            }
          }
          this.logger.error(
            `Sentinel forwardEvents partial fail: ${failureCount}/${records.length}`,
          );
          return {
            successCount: records.length - failureCount,
            failureCount,
            errors,
            latencyMs: Date.now() - start,
            adapterName: 'sentinel',
          };
        }
        throw uploadErr;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Sentinel forwardEvents FAIL (visiškas): ${msg}`);
      return {
        successCount: 0,
        failureCount: records.length,
        errors: records.slice(0, 50).map((r) => ({
          eventId: `${r.TimeGenerated}|${r.Action}|${r.ResourceId}`,
          error: msg,
        })),
        latencyMs: Date.now() - start,
        adapterName: 'sentinel',
      };
    }
  }
}
