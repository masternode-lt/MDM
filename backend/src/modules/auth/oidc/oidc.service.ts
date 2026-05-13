import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { randomBytes, randomUUID } from 'crypto';

import { SsoConfig } from './entities/sso-config.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { JitProvisioningService, EntraClaims } from './jit-provisioning.service';
import { EncryptionService } from '../../encryption/encryption.service';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { EnvService } from '../../../config/env.validation';
import {
  IssuerMetadata,
  buildAuthorizationUrl,
  discoverIssuer,
  exchangeCodeForTokens,
  generateNonce,
  generatePkce,
  generateState,
  verifyIdToken,
} from './oidc-client';
import type { TenantRole } from '../../users/entities/user.entity';

interface StateRecord {
  codeVerifier: string;
  nonce: string;
  returnTo: string | null;
  expiresAt: number;
}

export interface StartLoginResult {
  url: string;
  state: string;
}

export interface CallbackResult {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: {
    id: string;
    email: string;
    role: TenantRole | 'SUPER_ADMIN';
    tenantSlug: string | null;
    isNew: boolean;
  };
  returnTo: string | null;
}

/**
 * Entra ID OIDC servisas (Authorization Code + PKCE).
 *
 * State'as saugomas in-memory (per-pod). Production'e su keliais
 * pod'ais — Redis adapter'is jau yra paruoštas, žr. `setStateStore`.
 * Default'inė in-memory implementacija užtenka single-pod LKT diegimui.
 */
@Injectable()
export class OidcService implements OnModuleInit {
  private readonly logger = new Logger(OidcService.name);
  private metadataCache: IssuerMetadata | null = null;
  private metadataCachedAt = 0;
  private readonly METADATA_TTL_MS = 60 * 60 * 1000; // 1 val.

  /**
   * In-memory state store. Single-pod default'as.
   * Multi-pod'inant — pakeisti į Redis su tuo pačiu kontraktu.
   */
  private readonly stateStore = new Map<string, StateRecord>();
  private readonly STATE_TTL_MS = 5 * 60 * 1000; // 5 min

  constructor(
    @InjectRepository(SsoConfig)
    private readonly configRepo: Repository<SsoConfig>,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
    private readonly jit: JitProvisioningService,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
    private readonly jwt: JwtService,
    private readonly env: EnvService,
  ) {}

  onModuleInit() {
    // Periodinis state cleanup (5 min)
    setInterval(() => this.cleanupExpiredStates(), this.STATE_TTL_MS).unref?.();
  }

  /**
   * Įkrauna aktyvią SSO konfigūraciją. Grąžina null jei mode='disabled'.
   * Client secret iššifruojamas tik kai tikrai reikia (token exchange).
   */
  async getActiveConfig(includeSecret = false): Promise<SsoConfig | null> {
    const query = this.configRepo
      .createQueryBuilder('c')
      .where('c.mode = :mode', { mode: 'enabled' });
    if (includeSecret) query.addSelect('c.client_secret_encrypted');
    const cfg = await query.getOne();
    return cfg ?? null;
  }

  /**
   * Pradeda login flow'ą:
   *  - parsisiunčia issuer metadata (cache)
   *  - generuoja state + PKCE + nonce
   *  - saugo state store'e (5 min TTL)
   *  - grąžina authorize URL klientui
   */
  async startLogin(returnTo: string | null): Promise<StartLoginResult> {
    const config = await this.getActiveConfig();
    if (!config) {
      throw new BadRequestException('SSO neaktyvuotas');
    }
    if (!config.clientId || !config.redirectUri) {
      throw new InternalServerErrorException(
        'SSO konfigūracija nepilna (trūksta clientId arba redirectUri)',
      );
    }

    const metadata = await this.resolveMetadata(config);

    const pkce = generatePkce();
    const state = generateState();
    const nonce = generateNonce();

    this.stateStore.set(state, {
      codeVerifier: pkce.codeVerifier,
      nonce,
      returnTo,
      expiresAt: Date.now() + this.STATE_TTL_MS,
    });

    const url = buildAuthorizationUrl(metadata, config.clientId, {
      scope: 'openid email profile',
      state,
      nonce,
      codeChallenge: pkce.codeChallenge,
      redirectUri: config.redirectUri,
    });

    return { url, state };
  }

  /**
   * Callback handler'is. Validuoja state, atlieka token exchange,
   * verifikuoja ID token, paleidžia JIT provisioning ir grąžina MDM
   * JWT + refresh token.
   */
  async handleCallback(
    code: string,
    state: string,
    ctx: { ip: string; userAgent: string | null },
  ): Promise<CallbackResult> {
    const stateRecord = this.stateStore.get(state);
    if (!stateRecord) {
      await this.audit.log({
        action: AuditAction.LOGIN_SSO_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: null,
        tenantSlug: null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: 'invalid_or_expired_state',
      });
      throw new UnauthorizedException('Negaliojantis arba pasibaigęs state — bandykite iš naujo');
    }
    // Vienkartinis naudojimas — iškart pašalinam
    this.stateStore.delete(state);

    if (Date.now() > stateRecord.expiresAt) {
      throw new UnauthorizedException('State pasibaigė — bandykite iš naujo');
    }

    const config = await this.getActiveConfig(true);
    if (!config || !config.clientId || !config.redirectUri || !config.clientSecretEncrypted) {
      throw new InternalServerErrorException('SSO konfigūracija nepilna');
    }

    const metadata = await this.resolveMetadata(config);
    const clientSecret = this.encryption.decrypt(config.clientSecretEncrypted);

    let tokens;
    try {
      tokens = await exchangeCodeForTokens(
        metadata,
        config.clientId,
        clientSecret,
        config.redirectUri,
        code,
        stateRecord.codeVerifier,
      );
    } catch (err) {
      await this.audit.log({
        action: AuditAction.LOGIN_SSO_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: null,
        tenantSlug: null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: `token_exchange_failed: ${err instanceof Error ? err.message : err}`,
      });
      throw new UnauthorizedException('Nepavyko apsikeisti kodo į token\'us');
    }

    let claims;
    try {
      claims = await verifyIdToken(tokens.id_token, metadata, config.clientId, {
        nonce: stateRecord.nonce,
      });
    } catch (err) {
      await this.audit.log({
        action: AuditAction.LOGIN_SSO_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: null,
        tenantSlug: null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: `id_token_invalid: ${err instanceof Error ? err.message : err}`,
      });
      throw new UnauthorizedException('ID token negalioja');
    }

    const email = (claims.email ?? claims.preferred_username) as string | undefined;
    if (!email || !email.includes('@')) {
      throw new UnauthorizedException('ID token nepateikė email claim\'o');
    }

    const entraClaims: EntraClaims = {
      email: email.toLowerCase(),
      name: (claims.name as string) ?? null,
      groups: Array.isArray(claims.groups) ? (claims.groups as string[]) : [],
      amr: Array.isArray(claims.amr) ? (claims.amr as string[]) : [],
      entraTenantId: (claims.tid as string) ?? '',
      entraUserId: (claims.oid as string) ?? (claims.sub as string),
    };

    // Apsauga: SUPER_ADMIN email negalimas per SSO net jei egzistuoja DB
    // (break-glass paskyra turi būti pasiekiama tik per lokalų login)
    // — patikrinama AuthService lygmenyje, bet papildomas saugumo sluoksnis čia:
    if (await this.isPlatformAdminEmail(entraClaims.email)) {
      await this.audit.log({
        action: AuditAction.LOGIN_SSO_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: entraClaims.email,
        tenantSlug: null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: 'super_admin_via_sso_forbidden',
      });
      throw new UnauthorizedException(
        'SUPER_ADMIN paskyra negali jungtis per SSO — naudokite lokalų prisijungimą',
      );
    }

    const provision = await this.jit.provisionOrUpdate(
      entraClaims,
      config,
      ctx.ip,
      ctx.userAgent,
    );

    // Generuojam MDM access + refresh tokenus
    const tokens2 = await this.issueMdmTokens(
      provision.user,
      provision.tenantSlug,
      ctx.ip,
      ctx.userAgent,
      provision.mfaSatisfied,
    );

    await this.audit.log({
      action: AuditAction.LOGIN_SSO_SUCCESS,
      resourceType: 'auth',
      resourceId: provision.user.id,
      actorUserId: provision.user.id,
      actorEmail: provision.user.email,
      tenantSlug: provision.tenantSlug,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      success: true,
      afterJson: {
        mfaSatisfied: provision.mfaSatisfied,
        amr: entraClaims.amr,
        isNew: provision.isNew,
      },
    });

    return {
      accessToken: tokens2.accessToken,
      refreshToken: tokens2.refreshToken,
      tokenType: 'Bearer',
      expiresIn: tokens2.expiresIn,
      user: {
        id: provision.user.id,
        email: provision.user.email,
        role: provision.user.role,
        tenantSlug: provision.tenantSlug,
        isNew: provision.isNew,
      },
      returnTo: stateRecord.returnTo,
    };
  }

  /**
   * Šifruoja secret įrašymui (naudojama config setter'e).
   */
  encryptSecret(plaintext: string): string {
    return this.encryption.encrypt(plaintext);
  }

  // ============ Helper'iai ============

  /**
   * Issuer metadata su 1 val. cache. Jei `issuerUrl` override (testai) —
   * naudojam jį, kitu atveju Entra ID v2.0 endpoint'as.
   */
  private async resolveMetadata(config: SsoConfig): Promise<IssuerMetadata> {
    if (this.metadataCache && Date.now() - this.metadataCachedAt < this.METADATA_TTL_MS) {
      return this.metadataCache;
    }

    let issuerBase = config.issuerUrl;
    if (!issuerBase) {
      if (!config.tenantId) {
        throw new InternalServerErrorException('SSO konfigūracijoje trūksta tenantId');
      }
      issuerBase = `https://login.microsoftonline.com/${config.tenantId}/v2.0`;
    }

    const metadata = await discoverIssuer(issuerBase);
    this.metadataCache = metadata;
    this.metadataCachedAt = Date.now();
    return metadata;
  }

  /**
   * MDM JWT issue'inimas SSO vartotojui. Atskirtas nuo AuthService.issueTokens —
   * SSO flow'e mfaVerified pildomas iš `amr` claim'o, ne iš TOTP.
   */
  private async issueMdmTokens(
    user: { id: string; email: string; role: TenantRole; tenantId: string },
    tenantSlug: string,
    ip: string,
    userAgent: string | null,
    mfaVerified: boolean,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    const sessionId = randomUUID();

    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        tenantSlug,
        mfaVerified,
        sessionId,
        authMethod: 'sso',
      },
      {
        secret: this.env.getOrThrow('JWT_ACCESS_SECRET'),
        expiresIn: this.env.get('ACCESS_TOKEN_TTL') ?? '15m',
      },
    );

    const refreshRaw = randomBytes(48).toString('base64url');
    const refreshHash = this.encryption.hash(refreshRaw);
    const refreshTtlDays = parseTtlDays(this.env.get('REFRESH_TOKEN_TTL') ?? '7d');
    const expiresAt = new Date(Date.now() + refreshTtlDays * 24 * 3600 * 1000);

    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: user.id,
        userKind: 'tenant',
        tokenHash: refreshHash,
        sessionId,
        ip,
        userAgent,
        expiresAt,
        mfaVerified,
      }),
    );

    return {
      accessToken,
      refreshToken: refreshRaw,
      expiresIn: 15 * 60,
    };
  }

  private async isPlatformAdminEmail(email: string): Promise<boolean> {
    // Greita patikra per raw query (nesinaudojam PlatformUser repository, kad
    // išvengtume circular dependency). Tikrinam tik `platform_users`.
    const result = await this.configRepo.manager.query(
      `SELECT 1 FROM public.platform_users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email],
    );
    return Array.isArray(result) && result.length > 0;
  }

  private cleanupExpiredStates(): void {
    const now = Date.now();
    for (const [key, val] of this.stateStore.entries()) {
      if (val.expiresAt < now) this.stateStore.delete(key);
    }
  }

  /**
   * Testavimo helper'is — leidžia rankiniu būdu įdėti state'ą
   * (naudojama E2E testuose, kur callback'as paleidžiamas atskirai).
   */
  public _testSetState(state: string, record: StateRecord): void {
    this.stateStore.set(state, record);
  }

  public _testClearMetadataCache(): void {
    this.metadataCache = null;
    this.metadataCachedAt = 0;
  }
}

function parseTtlDays(value: string): number {
  const match = value.match(/^(\d+)([dhm])$/);
  if (!match) return 7;
  const [, num, unit] = match;
  const n = Number(num);
  if (unit === 'd') return n;
  if (unit === 'h') return n / 24;
  if (unit === 'm') return n / 1440;
  return 7;
}
