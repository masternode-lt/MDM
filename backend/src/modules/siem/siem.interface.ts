/**
 * SIEM modulio bendri tipai. Naudoja:
 *  - `SiemService` orkestruoti adapter'ius
 *  - `AuditForwardProcessor` siųsti įvykius
 *  - Adapter'iai (Sentinel, FortiSIEM) implementuoja `ISiemAdapter`
 *
 * Sub-agent B'ui (FortiSIEM): šis interface'as YRA fiksuotas — nekeisti.
 * Pridėti tik naują `fortisiem.adapter.ts`, kuris implementuoja `ISiemAdapter`.
 */

export const SIEM_ADAPTERS_TOKEN = Symbol('SIEM_ADAPTERS');

/**
 * Vienas audit įvykis paruoštas siuntimui į SIEM (sutvarkyta forma —
 * lauko pavadinimai atitinka Sentinel DCR schemą `MDM_AuditLog_CL`).
 */
export interface AuditEvent {
  /** Unikalus įvykio ID (paprastai `audit_log.id`) */
  eventId: string;
  /** Įvykio laikas (ISO 8601) — į Sentinel mapinama į `TimeGenerated` */
  timestamp: string;
  /** Tenant slug'as (pvz. `lkt-test`) — Sentinel'e kaip `TenantId` */
  tenantId: string | null;
  /** Veiksmo autoriaus UUID */
  actorUserId: string | null;
  /** Veiksmo autoriaus el. paštas */
  actorEmail: string | null;
  /** Veiksmas — žr. `AuditAction` enum'ą */
  action: string;
  /** Resurso tipas (`user`, `device`, `policy` ir t.t.) */
  resourceType: string;
  /** Resurso ID — gali būti UUID, slug, ar kita) */
  resourceId: string | null;
  /** Reikšmės prieš pakeitimą (dinaminis JSON) */
  beforeJson: Record<string, unknown> | null;
  /** Reikšmės po pakeitimo (dinaminis JSON) */
  afterJson: Record<string, unknown> | null;
  /** Klientinis IP */
  ipAddress: string | null;
  /** User-Agent header'is */
  userAgent: string | null;
  /** Veiksmo rezultatas */
  success: boolean;
  /** Klaidos pranešimas (jei `success=false`) */
  errorMessage: string | null;
  /** Kategorija — `STANDARD` arba `SECURITY_EVENT` */
  category: 'STANDARD' | 'SECURITY_EVENT';
  /** Severity — apskaičiuotas iš kategorijos (`Informational`/`Medium`/`High`) */
  severity: 'Informational' | 'Low' | 'Medium' | 'High' | 'Critical';
}

/**
 * Vieno adapter'io `forwardEvents()` rezultatas.
 */
export interface ForwardResult {
  /** Sėkmingai išsiųstų įvykių skaičius */
  successCount: number;
  /** Nesėkmingai išsiųstų įvykių skaičius */
  failureCount: number;
  /** Klaidų detalės (max 50 įrašų — kad nepripildytume DB) */
  errors: Array<{ eventId: string; error: string }>;
  /** Batch'o latency'is ms */
  latencyMs: number;
  /** Kuris adapter'is grąžino šitą rezultatą */
  adapterName: string;
}

/**
 * Connection test rezultatas (testConnection endpoint'ui).
 */
export interface TestConnectionResult {
  success: boolean;
  message: string;
  latencyMs: number;
  adapterName: string;
}

/**
 * Bendras SIEM adapter'io kontraktas. Visi adapter'iai (`sentinel`,
 * `fortisiem`, `noop`) jį implementuoja.
 */
export interface ISiemAdapter {
  /** Adapter'io ID — `sentinel`, `fortisiem`, `noop` */
  getName(): 'sentinel' | 'fortisiem' | 'noop';

  /** Pingina SIEM galinį tašką ir patikrina autentifikaciją */
  testConnection(): Promise<TestConnectionResult>;

  /** Persiunčia įvykių batch'ą. Adapter'is pats laikosi savo payload limito */
  forwardEvents(events: AuditEvent[]): Promise<ForwardResult>;
}
