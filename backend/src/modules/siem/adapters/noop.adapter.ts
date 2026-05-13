import { Injectable, Logger } from '@nestjs/common';
import {
  AuditEvent,
  ForwardResult,
  ISiemAdapter,
  TestConnectionResult,
} from './siem-adapter.interface';

/**
 * Default adapter'is, kuris naudojamas kai tenant'ui nesukonfigūruotas
 * nei Sentinel, nei FortiSIEM. Logina debug'ui, bet nieko nesiunčia.
 *
 * Naudojamas ir kai `SENTINEL_MODE=disabled` ir `FORTISIEM_MODE=disabled`.
 */
@Injectable()
export class NoopSiemAdapter implements ISiemAdapter {
  private readonly logger = new Logger(NoopSiemAdapter.name);

  getName(): 'noop' {
    return 'noop';
  }

  async testConnection(): Promise<TestConnectionResult> {
    return {
      success: true,
      message: 'Noop adapter\'is — SIEM persiuntimas išjungtas',
      latencyMs: 0,
      adapterName: 'noop',
    };
  }

  async forwardEvents(events: AuditEvent[]): Promise<ForwardResult> {
    this.logger.debug(`[NOOP] ${events.length} įvyk. praleisti (SIEM nesukonfigūruotas)`);
    return {
      successCount: events.length,
      failureCount: 0,
      errors: [],
      latencyMs: 0,
      adapterName: 'noop',
    };
  }
}
