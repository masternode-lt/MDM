/**
 * Re-export'as iš modulio root tipų — kad adapter'iai galėtų importuoti
 * iš to paties paketo ir nebūtų reikalingas circular path'as.
 *
 * Sub-agent B'ui (FortiSIEM): naudok šitą import path:
 *   `import { ISiemAdapter, AuditEvent, ForwardResult, TestConnectionResult }
 *      from './siem-adapter.interface';`
 */

export {
  ISiemAdapter,
  AuditEvent,
  ForwardResult,
  TestConnectionResult,
} from '../siem.interface';
