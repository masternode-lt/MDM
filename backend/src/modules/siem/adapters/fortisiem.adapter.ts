import { Logger } from '@nestjs/common';
import { Socket, createConnection } from 'net';
import { TLSSocket, connect as tlsConnect, ConnectionOptions as TlsConnectionOptions } from 'tls';
import { readFileSync } from 'fs';
import {
  AuditEvent,
  ForwardResult,
  ISiemAdapter,
  TestConnectionResult,
} from './siem-adapter.interface';
import {
  FortiSiemConfigDto,
  FortiSiemMode,
  FortiSiemProtocol,
  SyslogFacility,
  SyslogTrailer,
} from '../dto/fortisiem-config.dto';

// =====================================================================================
//  FortiSIEM (atsarginis SIEM) adapter'is
// =====================================================================================
//
//  Šis failas implementuoja `ISiemAdapter` interface'ą iš `siem.interface.ts`
//  (sub-agent A teritorija). Šio adapter'io paskirtis — siųsti audit įvykius
//  į vidinį LKT FortiSIEM kolektorių per RFC 5424 syslog protokolą.
//
//  Pagrindiniai punktai:
//
//   * Transportas — RFC 5424 syslog per TCP arba TCP/TLS (rekomenduojama).
//     UDP palaikomas tik atgaliniam suderinamumui ir nerekomenduojamas
//     KSRA atitikčiai (paketų praradimas, šifravimo trūkumas).
//
//   * Format'avimas — RFC 5424:
//
//        <PRIVAL>1 ISO_TIMESTAMP HOSTNAME APPNAME PROCID MSGID - JSON_BODY
//
//     PRIVAL = facility * 8 + severity.
//
//   * Du režimai:
//        - MockFortiSiemAdapter — viską logina į konsolę
//        - RealFortiSiemAdapter — atidaro TCP/TLS, siunčia, uždaro
//
//   * `forwardEvents` daro vieną TCP atidarymą per partiją (batch),
//     siunčia visus event'us, tada uždaro. Tai supaprastina connection
//     state'ą — neprižiūrim ilgalaikio gyvo lizdo, kuris reikalautų
//     periodinio keep-alive'o.
//
//   * Exponential backoff reconnect logika (`maxRetries`, `backoffInitialMs`).
//
// =====================================================================================

const ADAPTER_NAME = 'fortisiem' as const;

// =====================================================================================
//  Pagalbinės funkcijos — syslog facility / severity / message build'inimas
// =====================================================================================

const FACILITY_CODES: Record<SyslogFacility, number> = {
  [SyslogFacility.KERN]: 0,
  [SyslogFacility.USER]: 1,
  [SyslogFacility.MAIL]: 2,
  [SyslogFacility.DAEMON]: 3,
  [SyslogFacility.AUTH]: 4,
  [SyslogFacility.SYSLOG]: 5,
  [SyslogFacility.LPR]: 6,
  [SyslogFacility.NEWS]: 7,
  [SyslogFacility.UUCP]: 8,
  [SyslogFacility.CRON]: 9,
  [SyslogFacility.AUTHPRIV]: 10,
  [SyslogFacility.FTP]: 11,
  [SyslogFacility.LOCAL0]: 16,
  [SyslogFacility.LOCAL1]: 17,
  [SyslogFacility.LOCAL2]: 18,
  [SyslogFacility.LOCAL3]: 19,
  [SyslogFacility.LOCAL4]: 20,
  [SyslogFacility.LOCAL5]: 21,
  [SyslogFacility.LOCAL6]: 22,
  [SyslogFacility.LOCAL7]: 23,
};

/**
 * Syslog severity pagal RFC 5424:
 *   0=Emergency, 1=Alert, 2=Critical, 3=Error,
 *   4=Warning, 5=Notice, 6=Informational, 7=Debug.
 *
 * MDM mapping:
 *   - success=false                          → 3 (Error)
 *   - category=SECURITY_EVENT                → 4 (Warning)
 *   - kita                                   → 6 (Informational)
 */
export function severityFor(event: AuditEvent): number {
  if (event.success === false) return 3;
  if (event.category === 'SECURITY_EVENT') return 4;
  return 6;
}

/**
 * MSGID nustatymas pagal kategoriją. FortiSIEM parser'iuose šis laukas
 * naudojamas event tipui atskirti.
 */
export function msgIdFor(event: AuditEvent): string {
  return event.category === 'SECURITY_EVENT' ? 'MDM_SECURITY' : 'MDM_AUDIT';
}

/**
 * Sukonstruoja RFC 5424 syslog eilutę be transporto framing'o.
 *
 * Format:
 *   <PRIVAL>1 ISO_TIMESTAMP HOSTNAME APPNAME PROCID MSGID - JSON_BODY
 *
 * `-` reiškia, kad STRUCTURED-DATA dalies nėra (RFC NILVALUE).
 *
 * NB: HOSTNAME, APPNAME, PROCID, MSGID gali turėti tik spausdintinus ASCII
 * simbolius — `class-validator` to užtikrina DTO lygyje, čia mes papildomai
 * sanitarizuojam tik dėl viso ko (tarpus į pabraukimus).
 */
export function buildSyslogMessage(
  event: AuditEvent,
  cfg: FortiSiemConfigDto,
  procId: string,
): string {
  const facility = FACILITY_CODES[cfg.facility];
  const severity = severityFor(event);
  const prival = facility * 8 + severity;

  const hostname = sanitizeAscii(cfg.hostname, '-');
  const appName = sanitizeAscii(cfg.appName, '-');
  const procIdSanitized = sanitizeAscii(procId || '-', '-');
  const msgid = msgIdFor(event);

  // JSON body — kompaktiškas (be tarpų), kad parser'iui būtų vienoda linija.
  // Lauko vardus konvertuojam į snake_case, kad atitiktų FortiSIEM parser'io
  // konvencijas (žr. docs/fortisiem-setup.md §5.2).
  const jsonBody = JSON.stringify({
    event_id: event.eventId,
    timestamp: event.timestamp,
    tenant_id: event.tenantId,
    actor_user_id: event.actorUserId,
    actor_email: event.actorEmail,
    action: event.action,
    resource_type: event.resourceType,
    resource_id: event.resourceId,
    before: event.beforeJson ?? null,
    after: event.afterJson ?? null,
    ip: event.ipAddress,
    user_agent: event.userAgent,
    success: event.success,
    error_message: event.errorMessage,
    category: event.category,
    severity: event.severity,
  });

  return `<${prival}>1 ${event.timestamp} ${hostname} ${appName} ${procIdSanitized} ${msgid} - ${jsonBody}`;
}

/**
 * RFC 5424 leidžia tik US-ASCII spausdintinus simbolius
 * (be tarpų ir kontrol'inių). Pakeičiam tarpus į pabraukimus, neleistinus
 * baitus — į `fallback`.
 */
function sanitizeAscii(value: string, fallback: string): string {
  if (!value) return fallback;
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 0x20) {
      out += '_';
    } else if (code >= 0x21 && code <= 0x7e) {
      out += value[i];
    }
  }
  return out || fallback;
}

/**
 * Apvelka syslog eilutę TCP framing'u (RFC 6587).
 */
function frameForTcp(line: string, trailer: SyslogTrailer): string {
  switch (trailer) {
    case SyslogTrailer.OCTET_COUNTING: {
      const bytes = Buffer.byteLength(line, 'utf8');
      return `${bytes} ${line}`;
    }
    case SyslogTrailer.CRLF:
      return `${line}\r\n`;
    case SyslogTrailer.LF:
    default:
      return `${line}\n`;
  }
}

// =====================================================================================
//  Mock adapter
// =====================================================================================

/**
 * Mock implementacija — TCP/TLS lizdas neatidaromas, kiekvienam event'ui
 * sukonstruojama RFC 5424 eilutė ir loginama į konsolę / Nest logger'į.
 *
 * Naudojamas:
 *  - `FORTISIEM_MODE=mock`
 *  - integration test'uose, kuriuose verifikuojame format'avimą
 */
export class MockFortiSiemAdapter implements ISiemAdapter {
  private readonly logger = new Logger('FortiSIEM:MOCK');
  private readonly procId: string;

  constructor(private readonly cfg: FortiSiemConfigDto) {
    if (cfg.mode !== FortiSiemMode.MOCK) {
      throw new Error(
        `MockFortiSiemAdapter sukurtas su neteisingu režimu: ${cfg.mode}. Tikėtasi 'mock'.`,
      );
    }
    this.procId = String(process.pid || '-');
  }

  getName(): 'sentinel' | 'fortisiem' | 'noop' {
    return ADAPTER_NAME;
  }

  async testConnection(): Promise<TestConnectionResult> {
    this.logger.log('Test connection iškviestas — MOCK režimas, lizdas neatidaromas.');
    return {
      success: true,
      message: 'MOCK aktyvus',
      latencyMs: 0,
      adapterName: ADAPTER_NAME,
    };
  }

  async forwardEvents(events: AuditEvent[]): Promise<ForwardResult> {
    const started = Date.now();
    let successCount = 0;
    const errors: Array<{ eventId: string; error: string }> = [];

    for (const ev of events) {
      try {
        const line = buildSyslogMessage(ev, this.cfg, this.procId);
        this.logger.log(`[FORTISIEM MOCK] ${line}`);
        successCount++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push({
          eventId: ev.eventId,
          error: `Mock format'avimo klaida: ${message}`,
        });
      }
    }

    return {
      successCount,
      failureCount: errors.length,
      errors: errors.slice(0, 50),
      latencyMs: Date.now() - started,
      adapterName: ADAPTER_NAME,
    };
  }
}

// =====================================================================================
//  Real adapter (TCP / TCP-TLS)
// =====================================================================================

interface ActiveConnection {
  socket: Socket | TLSSocket;
  isTls: boolean;
}

/**
 * Tikras FortiSIEM adapter'is.
 *
 * Connection lifecycle:
 *   1. `forwardEvents()` iškviečiama → atidarom 1 lizdą.
 *   2. Visi event'ai konkat'enuojami į vieną write buffer'į,
 *      kiekvienas su trailer ('\n', '\r\n' ar octet-counting prefix).
 *   3. Po sėkmingo `write` ir `end` (FIN paket'as) — fix'inam laiką.
 *   4. Jei lizdas nukrenta — exponential backoff iki `maxRetries`.
 *
 * `testConnection()` siunčia tik vieną sintezuotą MDM_TEST_CONNECTION event'ą,
 * matuoja laiką tarp connect ir uždarymo.
 */
export class RealFortiSiemAdapter implements ISiemAdapter {
  private readonly logger = new Logger('FortiSIEM');
  private readonly procId: string;

  constructor(private readonly cfg: FortiSiemConfigDto) {
    if (cfg.mode !== FortiSiemMode.PRODUCTION) {
      throw new Error(
        `RealFortiSiemAdapter sukurtas su neteisingu režimu: ${cfg.mode}. Tikėtasi 'production'.`,
      );
    }
    if (!cfg.host) {
      throw new Error('Production režime FORTISIEM_HOST yra privalomas.');
    }
    if (cfg.protocol === FortiSiemProtocol.UDP) {
      this.logger.warn(
        'FORTISIEM_PROTOCOL=udp pasirinktas — KSRA atitikčiai rekomenduojama tcp-tls. ' +
          'UDP paketai gali būti pamesti, transportas nešifruotas.',
      );
    }
    this.procId = String(process.pid || '-');
  }

  getName(): 'sentinel' | 'fortisiem' | 'noop' {
    return ADAPTER_NAME;
  }

  async testConnection(): Promise<TestConnectionResult> {
    const started = Date.now();
    const testEvent: AuditEvent = {
      eventId: `test-${Date.now()}`,
      timestamp: new Date().toISOString(),
      tenantId: null,
      actorUserId: null,
      actorEmail: null,
      action: 'TEST_CONNECTION',
      resourceType: 'siem',
      resourceId: null,
      beforeJson: null,
      afterJson: { source: 'mdm-backend', purpose: 'connectivity check' },
      ipAddress: null,
      userAgent: null,
      success: true,
      errorMessage: null,
      category: 'STANDARD',
      severity: 'Informational',
    };

    // Custom MSGID `MDM_TEST_CONNECTION` — patogu FortiSIEM'e atskirti test'ą
    const line = buildSyslogMessage(testEvent, this.cfg, this.procId).replace(
      /\sMDM_AUDIT\s/,
      ' MDM_TEST_CONNECTION ',
    );

    try {
      await this.sendLines([line]);
      const latencyMs = Date.now() - started;
      return {
        success: true,
        message: `FortiSIEM (${this.cfg.protocol}) pasiekiamas adresu ${this.cfg.host}:${this.cfg.port}.`,
        latencyMs,
        adapterName: ADAPTER_NAME,
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      const reason = err instanceof Error ? err.message : String(err);
      this.logger.error(`testConnection nepavyko: ${reason}`);
      return {
        success: false,
        message: `Nepavyko prisijungti prie FortiSIEM (${this.cfg.host}:${this.cfg.port}): ${reason}`,
        latencyMs,
        adapterName: ADAPTER_NAME,
      };
    }
  }

  async forwardEvents(events: AuditEvent[]): Promise<ForwardResult> {
    const started = Date.now();
    if (events.length === 0) {
      return {
        successCount: 0,
        failureCount: 0,
        errors: [],
        latencyMs: 0,
        adapterName: ADAPTER_NAME,
      };
    }

    const lines: string[] = [];
    const formatErrors: Array<{ eventId: string; error: string }> = [];

    for (const ev of events) {
      try {
        lines.push(buildSyslogMessage(ev, this.cfg, this.procId));
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        formatErrors.push({
          eventId: ev.eventId,
          error: `Format'avimo klaida: ${message}`,
        });
      }
    }

    try {
      await this.sendLines(lines);
      return {
        successCount: lines.length,
        failureCount: formatErrors.length,
        errors: formatErrors.slice(0, 50),
        latencyMs: Date.now() - started,
        adapterName: ADAPTER_NAME,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Visi event'ai pažymimi kaip nepasiųsti — sub-agent A `SiemService`
      // tada įdeda juos į DLQ
      const transportErrors = events.map((ev) => ({
        eventId: ev.eventId,
        error: `Transporto klaida: ${message}`,
      }));
      const combined = [...formatErrors, ...transportErrors];
      return {
        successCount: 0,
        failureCount: events.length,
        errors: combined.slice(0, 50),
        latencyMs: Date.now() - started,
        adapterName: ADAPTER_NAME,
      };
    }
  }

  /**
   * Vienkartis siuntimas su exponential-backoff reconnect logika.
   */
  private async sendLines(lines: string[]): Promise<void> {
    const maxRetries = this.cfg.maxRetries ?? 5;
    const initialBackoff = this.cfg.backoffInitialMs ?? 500;
    let attempt = 0;
    let lastError: unknown;

    while (attempt <= maxRetries) {
      try {
        await this.sendLinesOnce(lines);
        return;
      } catch (err) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err);
        attempt++;
        if (attempt > maxRetries) break;
        const delay = Math.min(initialBackoff * Math.pow(2, attempt - 1), 30_000);
        const jitter = Math.floor(Math.random() * 200);
        const totalDelay = delay + jitter;
        this.logger.warn(
          `FortiSIEM siuntimas nepavyko (bandymas ${attempt}/${maxRetries}): ${message}. ` +
            `Kartoju po ${totalDelay} ms.`,
        );
        await this.sleep(totalDelay);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('Nežinoma FortiSIEM transporto klaida.');
  }

  /**
   * Vienas connect → write → end ciklas.
   */
  private async sendLinesOnce(lines: string[]): Promise<void> {
    const conn = await this.openConnection();
    const trailer = this.cfg.trailer ?? SyslogTrailer.LF;
    const payload = lines.map((l) => frameForTcp(l, trailer)).join('');
    const buffer = Buffer.from(payload, 'utf8');

    return new Promise<void>((resolve, reject) => {
      let finished = false;
      const cleanup = () => {
        conn.socket.removeAllListeners('error');
        conn.socket.removeAllListeners('close');
      };

      const finish = (err?: Error) => {
        if (finished) return;
        finished = true;
        cleanup();
        try {
          conn.socket.destroy();
        } catch {
          // ignore
        }
        if (err) reject(err);
        else resolve();
      };

      conn.socket.once('error', (err) => finish(err));
      conn.socket.once('close', (hadError) => {
        if (!finished) {
          if (hadError) {
            finish(new Error('FortiSIEM lizdas uždarytas su klaida.'));
          } else {
            finish();
          }
        }
      });

      conn.socket.write(buffer, (err) => {
        if (err) {
          finish(err);
          return;
        }
        // Half-close — leidžiame serveriui sutvirtinti gavimą.
        conn.socket.end();
      });
    });
  }

  /**
   * Connect TCP arba TCP/TLS lizdą su timeout.
   */
  private async openConnection(): Promise<ActiveConnection> {
    const timeoutMs = this.cfg.connectTimeoutMs ?? 5000;
    const host = this.cfg.host!;
    const port = this.cfg.port;

    if (this.cfg.protocol === FortiSiemProtocol.TCP_TLS) {
      return this.openTlsConnection(host, port, timeoutMs);
    }
    if (this.cfg.protocol === FortiSiemProtocol.TCP) {
      return this.openPlainTcpConnection(host, port, timeoutMs);
    }
    if (this.cfg.protocol === FortiSiemProtocol.UDP) {
      throw new Error(
        'UDP transportas šiame adapter\'yje nepalaikomas pilnai (atgalinis ' +
          'suderinamumas dokumentuotas, bet KSRA atitikčiai naudokite tcp-tls).',
      );
    }
    throw new Error(`Neatpažintas FORTISIEM_PROTOCOL: ${this.cfg.protocol}`);
  }

  private openPlainTcpConnection(
    host: string,
    port: number,
    timeoutMs: number,
  ): Promise<ActiveConnection> {
    return new Promise<ActiveConnection>((resolve, reject) => {
      const socket = createConnection({ host, port });
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error(`TCP prisijungimas prie ${host}:${port} viršijo ${timeoutMs} ms.`));
      }, timeoutMs);

      socket.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.setNoDelay(true);
        resolve({ socket, isTls: false });
      });
    });
  }

  private openTlsConnection(
    host: string,
    port: number,
    timeoutMs: number,
  ): Promise<ActiveConnection> {
    const tlsOpts: TlsConnectionOptions = {
      host,
      port,
      servername: host,
      minVersion: 'TLSv1.2',
      rejectUnauthorized: this.cfg.rejectUnauthorized ?? true,
    };

    if (this.cfg.caCertPath) {
      try {
        tlsOpts.ca = readFileSync(this.cfg.caCertPath);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Promise.reject(
          new Error(
            `Nepavyko perskaityti FortiSIEM CA sertifikato (${this.cfg.caCertPath}): ${message}`,
          ),
        );
      }
    }

    return new Promise<ActiveConnection>((resolve, reject) => {
      const socket = tlsConnect(tlsOpts);
      const timer = setTimeout(() => {
        socket.destroy();
        reject(
          new Error(
            `TLS prisijungimas / handshake prie ${host}:${port} viršijo ${timeoutMs} ms.`,
          ),
        );
      }, timeoutMs);

      socket.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      socket.once('secureConnect', () => {
        clearTimeout(timer);
        if (!socket.authorized && tlsOpts.rejectUnauthorized) {
          const reason = socket.authorizationError?.message ?? 'unknown';
          socket.destroy();
          reject(new Error(`FortiSIEM TLS sertifikato verifikacija nepavyko: ${reason}`));
          return;
        }
        socket.setNoDelay(true);
        resolve({ socket, isTls: true });
      });
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }
}

// =====================================================================================
//  Factory — naudosis sub-agent A `siem.module.ts`
// =====================================================================================

/**
 * Factory funkcija — kviečiama iš `siem.module.ts` per `useFactory:`.
 *
 * Grąžina `null`, jei `mode=disabled`, kad `SiemService` praleistų FortiSIEM
 * adapter'į registry'je.
 *
 * @example
 *  ```ts
 *  // siem.module.ts (sub-agent A)
 *  {
 *    provide: 'FORTISIEM_ADAPTER',
 *    inject: [ConfigService],
 *    useFactory: (cfg: ConfigService) =>
 *      buildFortiSiemAdapter({
 *        mode:     cfg.get('FORTISIEM_MODE'),
 *        host:     cfg.get('FORTISIEM_HOST'),
 *        port:     Number(cfg.get('FORTISIEM_PORT') ?? 6514),
 *        protocol: cfg.get('FORTISIEM_PROTOCOL') ?? 'tcp-tls',
 *        caCertPath: cfg.get('FORTISIEM_CA_CERT_PATH'),
 *        facility: cfg.get('FORTISIEM_FACILITY') ?? 'local0',
 *        appName:  cfg.get('FORTISIEM_APP_NAME') ?? 'mdm-backend',
 *        hostname: cfg.get('FORTISIEM_HOSTNAME') ?? 'mdm.lkt.lt',
 *      }),
 *  }
 *  ```
 */
export function buildFortiSiemAdapter(cfg: FortiSiemConfigDto): ISiemAdapter | null {
  switch (cfg.mode) {
    case FortiSiemMode.DISABLED:
      return null;
    case FortiSiemMode.MOCK:
      return new MockFortiSiemAdapter(cfg);
    case FortiSiemMode.PRODUCTION:
      return new RealFortiSiemAdapter(cfg);
    default:
      throw new Error(`Neatpažintas FORTISIEM_MODE: ${cfg.mode}`);
  }
}
