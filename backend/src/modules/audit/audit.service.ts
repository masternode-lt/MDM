import { Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { AuditAction, SECURITY_EVENT_ACTIONS } from './enums/audit-action.enum';
import { TenantContextService } from '../tenant-context/tenant-context.service';
import { SiemService } from '../siem/siem.service';

export interface AuditLogInput {
  action: AuditAction;
  resourceType: string;
  resourceId: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  tenantSlug: string | null;
  ip: string | null;
  userAgent: string | null;
  success: boolean;
  beforeJson?: Record<string, unknown> | null;
  afterJson?: Record<string, unknown> | null;
  errorMessage?: string | null;
  latencyMs?: number | null;
}

/**
 * Audit log servisas — INSERT-ONLY (ADR-010).
 *
 * NĖRA `update()`, `delete()`, `truncate()` metodų sąmoningai.
 * WORM principas trijuose sluoksniuose (DB GRANT'ai, aplikacija, monitoring).
 *
 * Veikia per `runWithSchema`, kad įrašai patektų į tenant'o `audit_log`.
 * Platformos lygio įvykiai (SUPER_ADMIN veiksmai be tenant'o) — saugomi į
 * `public.platform_audit_log` (sukurta migracijoje).
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantContext: TenantContextService,
    @Optional() private readonly siem?: SiemService,
  ) {}

  async log(input: AuditLogInput): Promise<void> {
    const category = SECURITY_EVENT_ACTIONS.includes(input.action) ? 'SECURITY_EVENT' : 'STANDARD';
    const eventId = randomUUID();
    const timestamp = new Date();
    try {
      if (input.tenantSlug) {
        const schema = TenantContextService.schemaFromSlug(input.tenantSlug);
        await this.tenantContext.runWithSchema(schema, async (em) => {
          await em.query(
            `INSERT INTO "${schema}".audit_log
             (id, timestamp, tenant_slug, actor_user_id, actor_email, action, resource_type, resource_id,
              before_json, after_json, ip, user_agent, success, error_message, latency_ms, category)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
            [
              eventId,
              timestamp,
              input.tenantSlug,
              input.actorUserId,
              input.actorEmail,
              input.action,
              input.resourceType,
              input.resourceId,
              input.beforeJson ?? null,
              input.afterJson ?? null,
              input.ip,
              input.userAgent,
              input.success,
              input.errorMessage ?? null,
              input.latencyMs ?? null,
              category,
            ],
          );
        });
      } else {
        await this.dataSource.query(
          `INSERT INTO public.platform_audit_log
           (id, timestamp, tenant_slug, actor_user_id, actor_email, action, resource_type, resource_id,
            before_json, after_json, ip, user_agent, success, error_message, latency_ms, category)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [
            eventId,
            timestamp,
            null,
            input.actorUserId,
            input.actorEmail,
            input.action,
            input.resourceType,
            input.resourceId,
            input.beforeJson ?? null,
            input.afterJson ?? null,
            input.ip,
            input.userAgent,
            input.success,
            input.errorMessage ?? null,
            input.latencyMs ?? null,
            category,
          ],
        );
      }
    } catch (err) {
      this.logger.error(`Audit log INSERT klaida: ${err instanceof Error ? err.message : err}`);
      return;
    }

    if (this.siem) {
      const event = SiemService.buildEvent({
        eventId,
        timestamp,
        tenantSlug: input.tenantSlug,
        actorUserId: input.actorUserId,
        actorEmail: input.actorEmail,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        beforeJson: input.beforeJson ?? null,
        afterJson: input.afterJson ?? null,
        ip: input.ip,
        userAgent: input.userAgent,
        success: input.success,
        errorMessage: input.errorMessage ?? null,
        category,
      });
      void this.siem.enqueueForward(input.tenantSlug, event);
    }
  }

  async query(
    tenantSlug: string,
    opts: { limit?: number; offset?: number; action?: string; from?: Date; to?: Date } = {},
  ): Promise<Array<Record<string, unknown>>> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    const limit = Math.min(opts.limit ?? 100, 1000);
    const offset = opts.offset ?? 0;
    const where: string[] = [];
    const params: unknown[] = [];
    if (opts.action) {
      params.push(opts.action);
      where.push(`action = $${params.length}`);
    }
    if (opts.from) {
      params.push(opts.from);
      where.push(`timestamp >= $${params.length}`);
    }
    if (opts.to) {
      params.push(opts.to);
      where.push(`timestamp <= $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    params.push(limit);
    params.push(offset);
    return this.tenantContext.runWithSchema(schema, async (em) =>
      em.query(
        `SELECT * FROM "${schema}".audit_log ${whereSql}
         ORDER BY timestamp DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      ),
    );
  }
}
