import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/**
 * FortiSIEM režimas (atsarginis SIEM).
 *
 * - `mock`       — adapter'is veikia, bet realiai į TCP/TLS lizdą nieko nesiunčia
 *                  (kiekvienas event'as logginamas konsolei kaip RFC 5424 eilutė).
 *                  Naudojamas testams ir CI aplinkoje.
 * - `production` — pilnas siuntimas į realų FortiSIEM kolektorių per TCP/TLS.
 * - `disabled`   — adapter'is į `SiemService` registry nepatenka (žr. `siem.service`).
 */
export enum FortiSiemMode {
  MOCK = 'mock',
  PRODUCTION = 'production',
  DISABLED = 'disabled',
}

/**
 * Transporto protokolas. UDP nerekomenduojamas KSRA atitikčiai (pakuotės gali
 * būti pamestos), tačiau palaikomas dėl atgalinio suderinamumo su pasenusiomis
 * FortiSIEM konfigūracijomis.
 */
export enum FortiSiemProtocol {
  TCP = 'tcp',
  UDP = 'udp',
  TCP_TLS = 'tcp-tls',
}

/**
 * Syslog facility kodai pagal RFC 5424. `local0..local7` (16..23) tipiškai
 * naudojami custom aplikacijoms — tai pasirenkamas variantas MDM event'ams.
 */
export enum SyslogFacility {
  KERN = 'kern',
  USER = 'user',
  MAIL = 'mail',
  DAEMON = 'daemon',
  AUTH = 'auth',
  SYSLOG = 'syslog',
  LPR = 'lpr',
  NEWS = 'news',
  UUCP = 'uucp',
  CRON = 'cron',
  AUTHPRIV = 'authpriv',
  FTP = 'ftp',
  LOCAL0 = 'local0',
  LOCAL1 = 'local1',
  LOCAL2 = 'local2',
  LOCAL3 = 'local3',
  LOCAL4 = 'local4',
  LOCAL5 = 'local5',
  LOCAL6 = 'local6',
  LOCAL7 = 'local7',
}

/**
 * Žinutės pabaigos žymėjimas TCP transporte. RFC 6587 specifikuoja du būdus:
 * - `newline`         (`\n`)         — paprastesnis, dažnesnis variantas.
 * - `octet-counting`  (numeris+SP+msg) — robustesnis, bet daugeliui parser'ių
 *                                       nereikalingas. FortiSIEM puikiai
 *                                       priima ir `\n` ir `\r\n`.
 */
export enum SyslogTrailer {
  LF = 'lf',
  CRLF = 'crlf',
  OCTET_COUNTING = 'octet-counting',
}

/**
 * DTO FortiSIEM adapter'io konfigūracijai.
 *
 * Naudojamas dviejose vietose:
 * 1. `ConfigService` įkeliant reikšmes iš `.env` paleidimo metu (žr.
 *    `siem.module.ts` factory `useFactory:`).
 * 2. UI `/admin/siem` puslapyje, kai admin'as per-tenant lygyje persirašo
 *    nustatymus (validuojama `class-validator`).
 */
export class FortiSiemConfigDto {
  @ApiProperty({
    enum: FortiSiemMode,
    example: FortiSiemMode.DISABLED,
    description: 'Adapter\'io režimas (mock / production / disabled).',
  })
  @IsEnum(FortiSiemMode, {
    message: 'Negaliojantis FortiSIEM režimas. Leistinos reikšmės: mock, production, disabled.',
  })
  mode!: FortiSiemMode;

  @ApiPropertyOptional({
    example: 'fortisiem.lkt.internal',
    description:
      'FortiSIEM kolektoriaus DNS vardas arba IP adresas. Privalomas, kai `mode=production`.',
  })
  @IsOptional()
  @IsString({ message: 'FORTISIEM_HOST turi būti tekstas.' })
  @MaxLength(255)
  host?: string;

  @ApiProperty({
    example: 6514,
    description: 'TCP/UDP portas. Standartinis TLS syslog portas — 6514, plain TCP — 514.',
  })
  @IsInt({ message: 'FORTISIEM_PORT turi būti sveikasis skaičius.' })
  @Min(1, { message: 'FORTISIEM_PORT turi būti didesnis už 0.' })
  @Max(65535, { message: 'FORTISIEM_PORT turi būti ne didesnis nei 65535.' })
  port!: number;

  @ApiProperty({
    enum: FortiSiemProtocol,
    example: FortiSiemProtocol.TCP_TLS,
    description: 'Transporto protokolas. KSRA reikalauja TLS — naudokite `tcp-tls`.',
  })
  @IsEnum(FortiSiemProtocol, {
    message: 'Negaliojantis FortiSIEM protokolas. Leistini: tcp, udp, tcp-tls.',
  })
  protocol!: FortiSiemProtocol;

  @ApiPropertyOptional({
    example: '/run/secrets/fortisiem-ca.pem',
    description:
      'CA sertifikato failo kelias serverio TLS verifikacijai. Privalomas, jei `protocol=tcp-tls`.',
  })
  @IsOptional()
  @IsString({ message: 'FORTISIEM_CA_CERT_PATH turi būti tekstas.' })
  @MaxLength(1024)
  caCertPath?: string;

  @ApiProperty({
    enum: SyslogFacility,
    example: SyslogFacility.LOCAL0,
    description: 'Syslog facility. Standartiškai `local0` (kodas 16) custom aplikacijoms.',
  })
  @IsEnum(SyslogFacility, {
    message: 'Negaliojantis syslog facility.',
  })
  facility!: SyslogFacility;

  @ApiProperty({
    example: 'mdm-backend',
    description: 'RFC 5424 APP-NAME laukas. Identifikuoja proceso vardą.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(48)
  @Matches(/^[\x21-\x7E]+$/, {
    message: 'FORTISIEM_APP_NAME gali turėti tik spausdintinus ASCII simbolius (be tarpų).',
  })
  appName!: string;

  @ApiProperty({
    example: 'mdm.lkt.lt',
    description: 'RFC 5424 HOSTNAME laukas. Pageidautina FQDN.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/^[\x21-\x7E]+$/, {
    message: 'FORTISIEM_HOSTNAME gali turėti tik spausdintinus ASCII simbolius (be tarpų).',
  })
  hostname!: string;

  @ApiPropertyOptional({
    enum: SyslogTrailer,
    example: SyslogTrailer.LF,
    default: SyslogTrailer.LF,
    description: 'TCP framing būdas. Default `lf` (\\n).',
  })
  @IsOptional()
  @IsEnum(SyslogTrailer, {
    message: 'Negaliojantis FORTISIEM_TRAILER. Leistini: lf, crlf, octet-counting.',
  })
  trailer?: SyslogTrailer;

  @ApiPropertyOptional({
    example: 5000,
    default: 5000,
    description: 'TCP connect / handshake timeout (ms).',
  })
  @IsOptional()
  @IsInt({ message: 'connectTimeoutMs turi būti sveikasis skaičius.' })
  @Min(100)
  @Max(60_000)
  connectTimeoutMs?: number;

  @ApiPropertyOptional({
    example: 500,
    default: 500,
    description: 'Pradinis exponential-backoff delsos žingsnis (ms) prie reconnect logikos.',
  })
  @IsOptional()
  @IsInt({ message: 'backoffInitialMs turi būti sveikasis skaičius.' })
  @Min(50)
  @Max(60_000)
  backoffInitialMs?: number;

  @ApiPropertyOptional({
    example: 5,
    default: 5,
    description: 'Maksimalus reconnect bandymų skaičius prieš `forwardEvents` grąžinant failure.',
  })
  @IsOptional()
  @IsInt({ message: 'maxRetries turi būti sveikasis skaičius.' })
  @Min(0)
  @Max(20)
  maxRetries?: number;

  @ApiPropertyOptional({
    example: true,
    default: true,
    description:
      'Ar tikrinti serverio TLS sertifikato CN/SAN. KSRA atitikčiai — `true`. Tik laboratorijai galima `false`.',
  })
  @IsOptional()
  @IsBoolean({ message: 'rejectUnauthorized turi būti boolean.' })
  rejectUnauthorized?: boolean;
}
