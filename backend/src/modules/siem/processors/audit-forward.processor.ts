import { Processor, WorkerHost, InjectQueue } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { EnvService } from '../../../config/env.validation';
import { SiemService } from '../siem.service';
import { AuditEvent } from '../siem.interface';

/**
 * BullMQ processor'is audit įvykiams persiųsti į SIEM (ADR-004).
 *
 * Strategija:
 *  1. Įvykiai atkeliauja per `audit-forward` eilę po vieną (iš `AuditService.log()`)
 *  2. Processor'is juos akumuliuoja į RAM buffer'į pagal `tenantSlug`
 *  3. Kai buffer'is pasiekia `SENTINEL_BATCH_SIZE` ARBA praeina
 *     `SENTINEL_FLUSH_INTERVAL_SEC` sek nuo paskutinio flush'o — siunčiama
 *  4. Visi aktyvūs tenant'o adapter'iai (Sentinel + FortiSIEM) gauna tą patį
 *     batch'ą lygiagrečiai per `Promise.allSettled()`
 *  5. Po 5 retry — perkelia į `siem-forward-dlq` eilę (BullMQ retry mechanizmas)
 *
 * NB: `WorkerHost` apdoroja PO VIENĄ job'ą — kiekvienas job'as turi vieną
 * `AuditEvent`. Batch'inimas vyksta `flushPendingBatches()` per-tenant lygyje
 * (ne BullMQ lygyje), nes BullMQ nepalaiko native batch'ingo.
 */

interface ForwardJob {
  tenantSlug: string | null;
  event: AuditEvent;
}

interface TenantBuffer {
  events: AuditEvent[];
  firstEnqueuedAt: number;
}

@Processor('audit-forward')
export class AuditForwardProcessor extends WorkerHost {
  private readonly logger = new Logger(AuditForwardProcessor.name);
  private readonly buffer = new Map<string, TenantBuffer>();
  private readonly batchSize: number;
  private readonly flushIntervalMs: number;
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly siem: SiemService,
    private readonly env: EnvService,
    @InjectQueue('siem-forward-dlq') private readonly dlq: Queue,
  ) {
    super();
    this.batchSize = env.getNumber('SENTINEL_BATCH_SIZE', 100);
    this.flushIntervalMs = env.getNumber('SENTINEL_FLUSH_INTERVAL_SEC', 30) * 1000;
    this.startFlushTimer();
  }

  /**
   * BullMQ entrypoint'as kiekvienam job'ui. NEMETAM exception'ų reorientavimui
   * į DLQ — DLQ keliama tik kai BullMQ baigia visus retry'us (`onFailed` event).
   *
   * Kiekvienas job'as įdedamas į per-tenant buffer'į. Jei buffer'is pasiekia
   * batch_size — flushinasi iš karto. Kitu atveju — laukia timer'io.
   */
  async process(job: Job<ForwardJob>): Promise<void> {
    const key = job.data.tenantSlug ?? '__platform__';
    let buf = this.buffer.get(key);
    if (!buf) {
      buf = { events: [], firstEnqueuedAt: Date.now() };
      this.buffer.set(key, buf);
    }
    buf.events.push(job.data.event);

    if (buf.events.length >= this.batchSize) {
      await this.flushTenantBatch(key);
    }
  }

  /**
   * BullMQ event'as kai job'as galutinai nepavyko (po visų retry'ų).
   * Pridedam į `siem-forward-dlq` eilę manualinei inspekcijai.
   */
  async onFailed(job: Job<ForwardJob> | undefined, err: Error): Promise<void> {
    if (!job) return;
    if ((job.attemptsMade ?? 0) >= (job.opts.attempts ?? 5)) {
      this.logger.error(
        `Audit forward DLQ: tenant=${job.data.tenantSlug} eventId=${job.data.event.eventId} klaida=${err.message}`,
      );
      try {
        await this.dlq.add('dead', { reason: err.message, original: job.data });
      } catch (dlqErr) {
        this.logger.error(
          `Nepavyko įdėti į DLQ: ${dlqErr instanceof Error ? dlqErr.message : dlqErr}`,
        );
      }
    }
  }

  /**
   * Periodinis flush'as — siunčia tuos buffer'ius, kurie buvo užpildomi
   * seniau nei `flushIntervalMs`. Tai užtikrina, kad neaktyviuose tenant'uose
   * įvykiai nepasimerktų buffer'yje per ilgai.
   */
  private startFlushTimer(): void {
    if (this.flushTimer) return;
    // Tikrinam kas pusę flush'o intervalo
    const tick = Math.max(5_000, Math.floor(this.flushIntervalMs / 2));
    this.flushTimer = setInterval(() => {
      void this.flushExpiredBuffers();
    }, tick);
    // Kad Node procesas nebūtų laikomas šio timer'io
    this.flushTimer.unref?.();
  }

  private async flushExpiredBuffers(): Promise<void> {
    const now = Date.now();
    const expired: string[] = [];
    for (const [key, buf] of this.buffer.entries()) {
      if (buf.events.length === 0) continue;
      if (now - buf.firstEnqueuedAt >= this.flushIntervalMs) {
        expired.push(key);
      }
    }
    for (const key of expired) {
      await this.flushTenantBatch(key);
    }
  }

  /**
   * Flushina vieną tenant buffer'į per VISUS jo aktyvius adapter'ius
   * (Sentinel + FortiSIEM lygiagrečiai). Įrašo rezultatą į `siem_forward_log`.
   */
  private async flushTenantBatch(key: string): Promise<void> {
    const buf = this.buffer.get(key);
    if (!buf || buf.events.length === 0) return;

    const events = buf.events.splice(0, buf.events.length); // atomiškai paimam ir ištuštinam
    buf.firstEnqueuedAt = Date.now();

    const tenantSlug = key === '__platform__' ? null : key;
    const batchId = randomUUID();

    const adapters = await this.siem.getAdaptersForTenant(tenantSlug);
    this.logger.debug(
      `Flush batch ${batchId}: tenant=${tenantSlug ?? 'platform'}, ` +
        `events=${events.length}, adapters=${adapters.map((a) => a.getName()).join(',')}`,
    );

    // Visiems adapter'iams lygiagrečiai — jei vienas down, kitas dirba.
    const results = await Promise.allSettled(
      adapters.map((adapter) => adapter.forwardEvents(events)),
    );

    for (let i = 0; i < results.length; i++) {
      const adapter = adapters[i];
      const result = results[i];
      if (result.status === 'fulfilled') {
        await this.siem.logForwardBatch(
          tenantSlug,
          adapter.getName(),
          events.length,
          result.value.successCount,
          result.value.failureCount,
          batchId,
          result.value.latencyMs,
          result.value.errors.length > 0
            ? JSON.stringify(result.value.errors.slice(0, 5))
            : null,
        );
      } else {
        const msg = result.reason instanceof Error ? result.reason.message : String(result.reason);
        this.logger.error(`Adapter'is ${adapter.getName()} numetė: ${msg}`);
        await this.siem.logForwardBatch(
          tenantSlug,
          adapter.getName(),
          events.length,
          0,
          events.length,
          batchId,
          0,
          msg,
        );
      }
    }
  }
}
