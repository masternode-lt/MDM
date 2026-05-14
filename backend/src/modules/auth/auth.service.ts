import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { randomBytes, randomUUID } from 'crypto';
import { Response } from 'express';

import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { MfaSetupDto } from './dto/mfa-setup.dto';
import { MfaVerifyDto } from './dto/mfa-verify.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RefreshToken } from './entities/refresh-token.entity';
import { User } from '../users/entities/user.entity';
import { PlatformUser } from '../users/entities/platform-user.entity';
import { MfaService } from './mfa.service';
import { PasswordService } from './password.service';
import { EnvService } from '../../config/env.validation';
import { EncryptionService } from '../encryption/encryption.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import { AuthenticatedUser } from '../../common/decorators/current-user.decorator';

interface RequestContext {
  ip: string;
  userAgent: string | null;
  response: Response;
}

type AuthSubject =
  | { kind: 'platform'; user: PlatformUser }
  | { kind: 'tenant'; user: User; tenantSlug: string };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(PlatformUser)
    private readonly platformUsers: Repository<PlatformUser>,
    private readonly jwt: JwtService,
    private readonly mfa: MfaService,
    private readonly passwords: PasswordService,
    private readonly env: EnvService,
    private readonly encryption: EncryptionService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Pirmas login žingsnis. Jei MFA įjungta — grąžinamas `mfaRequired: true`
   * kartu su laikinu `mfaChallengeToken'u` (5 min TTL), kuriuo klientas
   * vykdo /auth/mfa/verify. Jei MFA neįjungta — iškart grąžinami access/refresh.
   */
  async login(dto: LoginDto, ctx: RequestContext) {
    const subject = await this.resolveSubject(dto.email);

    if (!subject) {
      // BUG-010: prieš metant 401, atliekam fake bcrypt verify, kad
      // response time būtų lygus realiam login (anti-timing attack).
      // ThrottlerGuard'as @Throttle({login:{limit:5,ttl:60s}}) jau gina IP lygyje.
      await this.passwords.verify(
        dto.password,
        '$2b$10$0000000000000000000000.0000000000000000000000000000000000',
      );
      await this.audit.log({
        action: AuditAction.LOGIN_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: dto.email,
        tenantSlug: null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: 'unknown_user',
      });
      // Nepateikiam diferencijavimo (unknown user vs bad password) — saugumas
      throw new UnauthorizedException('Negaliojantys kredencialai');
    }

    if (this.isLocked(subject)) {
      await this.audit.log({
        action: AuditAction.LOGIN_FAILED,
        resourceType: 'auth',
        resourceId: subject.user.id,
        actorUserId: subject.user.id,
        actorEmail: dto.email,
        tenantSlug: subject.kind === 'tenant' ? subject.tenantSlug : null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: 'account_locked',
      });
      throw new HttpException('Paskyra užrakinta', 423);
    }

    const passwordOk = await this.passwords.verify(dto.password, subject.user.passwordHash);
    if (!passwordOk) {
      await this.handleFailedLogin(subject);
      await this.audit.log({
        action: AuditAction.LOGIN_FAILED,
        resourceType: 'auth',
        resourceId: subject.user.id,
        actorUserId: subject.user.id,
        actorEmail: dto.email,
        tenantSlug: subject.kind === 'tenant' ? subject.tenantSlug : null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: 'bad_password',
      });
      throw new UnauthorizedException('Negaliojantys kredencialai');
    }

    // Sėkmingas — atstatom failed counter'į
    await this.resetFailedCounter(subject);

    // BUG-016: MFA reikalavimas TIK jei secret įdiegtas IR aktyvuotas
    // (mfaPendingActivation=true reiškia setup pradėtas, bet TOTP dar netvirtintas).
    const mfaConfigured = Boolean(subject.user.mfaSecret) && !subject.user.mfaPendingActivation;
    if (mfaConfigured) {
      // Grąžinam laikiną challenge tokeną (5 min). Frontend tipas:
      // `{ status: 'MFA_REQUIRED', challengeId }` (žr. frontend/src/types/auth.ts).
      const challenge = await this.jwt.signAsync(
        { sub: subject.user.id, kind: 'mfa-challenge', email: dto.email },
        { secret: this.env.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: '5m' },
      );
      return {
        status: 'MFA_REQUIRED' as const,
        challengeId: challenge,
        // Legacy laukai (backwards compat, jei kažkur naudojami):
        mfaRequired: true,
        mfaChallengeToken: challenge,
      };
    }

    return this.issueTokens(subject, ctx);
  }

  async verifyMfa(dto: MfaVerifyDto, ctx: RequestContext) {
    let payload: { sub: string; kind: string; email: string };
    try {
      payload = await this.jwt.verifyAsync(dto.mfaChallengeToken, {
        secret: this.env.getOrThrow('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Negaliojantis MFA challenge token');
    }
    if (payload.kind !== 'mfa-challenge') {
      throw new UnauthorizedException('Negaliojantis challenge tipas');
    }

    const subject = await this.resolveSubject(payload.email);
    if (!subject || subject.user.id !== payload.sub) {
      throw new UnauthorizedException('Negalima rasti vartotojo');
    }
    if (!subject.user.mfaSecret) {
      throw new UnauthorizedException('MFA nesukonfigūruota');
    }

    const secret = this.encryption.decrypt(subject.user.mfaSecret);
    const valid = this.mfa.verify(dto.totpCode, secret);
    if (!valid) {
      await this.audit.log({
        action: AuditAction.MFA_FAILED,
        resourceType: 'auth',
        resourceId: subject.user.id,
        actorUserId: subject.user.id,
        actorEmail: subject.user.email,
        tenantSlug: subject.kind === 'tenant' ? subject.tenantSlug : null,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
      });
      throw new UnauthorizedException('Negaliojantis TOTP kodas');
    }

    return this.issueTokens(subject, ctx, { mfaVerified: true });
  }

  async setupMfa(user: AuthenticatedUser, dto: MfaSetupDto) {
    // Tik admin rolėms — MFA privaloma, kiti gali pasirinkti
    if (user.role !== 'SUPER_ADMIN' && user.role !== 'TENANT_ADMIN' && !dto.optIn) {
      throw new ForbiddenException('MFA įjungimas reikalauja optIn=true');
    }
    const { secret, otpauthUrl, qrDataUrl } = await this.mfa.generate(user.email, 'MDM-LKT');

    const encryptedSecret = this.encryption.encrypt(secret);

    if (user.tenantId) {
      await this.users.update({ id: user.sub }, { mfaSecret: encryptedSecret, mfaPendingActivation: true });
    } else {
      await this.platformUsers.update({ id: user.sub }, { mfaSecret: encryptedSecret, mfaPendingActivation: true });
    }

    await this.audit.log({
      action: AuditAction.MFA_SETUP_INITIATED,
      resourceType: 'user',
      resourceId: user.sub,
      actorUserId: user.sub,
      actorEmail: user.email,
      tenantSlug: user.tenantSlug,
      ip: '',
      userAgent: null,
      success: true,
    });

    return { otpauthUrl, qrDataUrl };
  }

  async refresh(dto: { refreshToken: string }, ctx: RequestContext) {
    const tokenHash = this.encryption.hash(dto.refreshToken);
    const stored = await this.refreshTokens.findOne({
      where: { tokenHash, revokedAt: IsNull() },
    });
    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Negaliojantis refresh token');
    }

    // Token rotation — senas revoke'inamas, naujas pakeičia
    const subject = await this.resolveSubjectById(stored.userId, stored.userKind);
    if (!subject) throw new UnauthorizedException('Vartotojas nerastas');

    await this.refreshTokens.update(
      { id: stored.id },
      { revokedAt: new Date(), replacedByTokenId: null },
    );

    return this.issueTokens(subject, ctx, { mfaVerified: stored.mfaVerified });
  }

  async logout(user: AuthenticatedUser, ctx: RequestContext) {
    // Revoke visi aktyvūs refresh tokenai šiai sesijai
    await this.refreshTokens.update(
      { userId: user.sub, sessionId: user.sessionId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    ctx.response.clearCookie('csrf-token');

    await this.audit.log({
      action: AuditAction.LOGOUT,
      resourceType: 'auth',
      resourceId: user.sub,
      actorUserId: user.sub,
      actorEmail: user.email,
      tenantSlug: user.tenantSlug,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      success: true,
    });
  }

  /**
   * Grąžina aktualų prisijungusio vartotojo profilį (be jautrių laukų).
   * Naudojamas frontend'o `/api/auth/me` endpoint'e — leidžia atstatyti
   * state'ą po page refresh'o naudojant tik access tokeną.
   */
  async getCurrentUser(user: AuthenticatedUser) {
    if (user.role === 'SUPER_ADMIN') {
      const platform = await this.platformUsers.findOne({ where: { id: user.sub } });
      if (!platform) {
        throw new UnauthorizedException('Vartotojas nerastas');
      }
      return {
        id: platform.id,
        email: platform.email,
        fullName: platform.fullName,
        role: 'SUPER_ADMIN' as const,
        tenantSlug: null,
        mfaEnabled: Boolean(platform.mfaSecret),
        mfaRequired: false,
        tenants: [],
        activeTenantSlug: undefined,
        lastLoginAt: platform.lastLoginAt,
      };
    }

    const tenantUser = await this.users.findOne({
      where: { id: user.sub },
      relations: ['tenant'],
    });
    if (!tenantUser) {
      throw new UnauthorizedException('Vartotojas nerastas');
    }
    const tenantSlug = tenantUser.tenant?.slug ?? user.tenantSlug ?? null;
    const tenants = tenantUser.tenant
      ? [{ slug: tenantUser.tenant.slug, name: tenantUser.tenant.name }]
      : [];
    return {
      id: tenantUser.id,
      email: tenantUser.email,
      fullName: tenantUser.fullName,
      role: tenantUser.role,
      tenantSlug,
      mfaEnabled: Boolean(tenantUser.mfaSecret),
      mfaRequired: false,
      tenants,
      activeTenantSlug: tenantSlug ?? undefined,
      lastLoginAt: tenantUser.lastLoginAt,
    };
  }

  /**
   * Slaptažodžio keitimas (savo). Verifikuoja seną slaptažodį, tikrina
   * istoriją (paskutiniai 5), audit log'as, visi refresh tokenai revoke'inami
   * (force re-login).
   */
  async changePassword(
    user: AuthenticatedUser,
    dto: ChangePasswordDto,
    ctx: { ip: string; userAgent: string | null },
  ) {
    if (dto.currentPassword === dto.newPassword) {
      throw new HttpException('Naujas slaptažodis turi skirtis nuo dabartinio', HttpStatus.BAD_REQUEST);
    }

    // Politikos validacija (papildomas sluoksnis prie regex'o DTO'e)
    this.passwords.validatePolicy(dto.newPassword, { email: user.email });

    // Gauname user'į su passwordHash + passwordHistory (select:false laukai)
    const isPlatform = user.role === 'SUPER_ADMIN';
    let passwordHash: string;
    let passwordHistory: string[];

    if (isPlatform) {
      const row = await this.platformUsers
        .createQueryBuilder('u')
        .addSelect(['u.passwordHash', 'u.passwordHistory'])
        .where('u.id = :id', { id: user.sub })
        .getOne();
      if (!row) throw new UnauthorizedException('Vartotojas nerastas');
      passwordHash = row.passwordHash;
      passwordHistory = row.passwordHistory ?? [];
    } else {
      const row = await this.users
        .createQueryBuilder('u')
        .addSelect(['u.passwordHash', 'u.passwordHistory'])
        .where('u.id = :id', { id: user.sub })
        .getOne();
      if (!row) throw new UnauthorizedException('Vartotojas nerastas');
      passwordHash = row.passwordHash;
      passwordHistory = row.passwordHistory ?? [];
    }

    const currentOk = await this.passwords.verify(dto.currentPassword, passwordHash);
    if (!currentOk) {
      await this.audit.log({
        action: AuditAction.PASSWORD_CHANGED,
        resourceType: 'auth',
        resourceId: user.sub,
        actorUserId: user.sub,
        actorEmail: user.email,
        tenantSlug: user.tenantSlug,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        success: false,
        errorMessage: 'bad_current_password',
      });
      throw new UnauthorizedException('Negaliojantis dabartinis slaptažodis');
    }

    // Istorijos patikra — paskutiniai iki 5
    const recentHistory = (passwordHistory ?? []).slice(-5);
    const reused = await this.passwords.isInHistory(dto.newPassword, recentHistory);
    if (reused) {
      throw new HttpException(
        'Slaptažodis jau buvo naudotas paskutinėse 5 versijose',
        HttpStatus.BAD_REQUEST,
      );
    }

    const newHash = await this.passwords.hash(dto.newPassword);
    const nextHistory = [...recentHistory, passwordHash].slice(-5);
    const now = new Date();

    if (isPlatform) {
      await this.platformUsers.update(
        { id: user.sub },
        {
          passwordHash: newHash,
          passwordHistory: nextHistory,
          passwordChangedAt: now,
        } as any,
      );
    } else {
      await this.users.update(
        { id: user.sub },
        {
          passwordHash: newHash,
          passwordHistory: nextHistory,
          passwordChangedAt: now,
        } as any,
      );
    }

    // Revoke visus aktyvius refresh tokenus (force re-login)
    await this.refreshTokens.update(
      { userId: user.sub, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    await this.audit.log({
      action: AuditAction.PASSWORD_CHANGED,
      resourceType: 'auth',
      resourceId: user.sub,
      actorUserId: user.sub,
      actorEmail: user.email,
      tenantSlug: user.tenantSlug,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      success: true,
    });
  }

  // ============ Vidiniai helper'iai ============

  private async issueTokens(
    subject: AuthSubject,
    ctx: RequestContext,
    opts: { mfaVerified?: boolean } = {},
  ) {
    const sessionId = randomUUID();
    const role =
      subject.kind === 'platform' ? 'SUPER_ADMIN' : subject.user.role;
    const tenantId = subject.kind === 'tenant' ? subject.user.tenantId : null;
    const tenantSlug = subject.kind === 'tenant' ? subject.tenantSlug : null;

    const accessToken = await this.jwt.signAsync(
      {
        sub: subject.user.id,
        email: subject.user.email,
        role,
        tenantId,
        tenantSlug,
        mfaVerified: opts.mfaVerified ?? false,
        sessionId,
      },
      {
        secret: this.env.getOrThrow('JWT_ACCESS_SECRET'),
        expiresIn: this.env.get('ACCESS_TOKEN_TTL') ?? '15m',
      },
    );

    // Refresh — opaque random token
    const refreshTokenRaw = randomBytes(48).toString('base64url');
    const refreshHash = this.encryption.hash(refreshTokenRaw);
    const refreshTtlDays = this.parseTtlDays(this.env.get('REFRESH_TOKEN_TTL') ?? '7d');
    const expiresAt = new Date(Date.now() + refreshTtlDays * 24 * 3600 * 1000);

    await this.refreshTokens.save(
      this.refreshTokens.create({
        userId: subject.user.id,
        userKind: subject.kind,
        tokenHash: refreshHash,
        sessionId,
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        expiresAt,
        mfaVerified: opts.mfaVerified ?? false,
      }),
    );

    // CSRF cookie
    const csrfToken = randomBytes(24).toString('base64url');
    ctx.response.cookie('csrf-token', csrfToken, {
      httpOnly: false,
      secure: true,
      sameSite: 'strict',
      maxAge: refreshTtlDays * 24 * 3600 * 1000,
    });

    await this.audit.log({
      action: AuditAction.LOGIN_SUCCESS,
      resourceType: 'auth',
      resourceId: subject.user.id,
      actorUserId: subject.user.id,
      actorEmail: subject.user.email,
      tenantSlug,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      success: true,
    });

    // Tenants array, kurio laukia frontend (`TenantMembership[]`).
    // Tenant user'iai turi vieną tenant'ą; SUPER_ADMIN — null (UI rodo
    // platformos lygmens vaizdą).
    const tenants =
      subject.kind === 'tenant' && subject.user.tenant
        ? [{ slug: subject.user.tenant.slug, name: subject.user.tenant.name }]
        : [];

    return {
      // `status: 'OK'` reikalingas frontend discriminated union'ui
      // (žr. frontend/src/types/auth.ts LoginResponse).
      status: 'OK' as const,
      accessToken,
      refreshToken: refreshTokenRaw,
      tokenType: 'Bearer' as const,
      expiresIn: 15 * 60,
      user: {
        id: subject.user.id,
        email: subject.user.email,
        role,
        tenantSlug,
        mfaEnabled: Boolean(subject.user.mfaSecret),
        mfaRequired: false,
        tenants,
        activeTenantSlug: tenantSlug ?? undefined,
      },
    };
  }

  private async resolveSubject(email: string): Promise<AuthSubject | null> {
    // `passwordHash` ir `mfaSecret` entitete pažymėti `select: false` (saugumas),
    // todėl login flow'e privalo būti eksplicit `addSelect` — kitaip
    // `passwords.verify()` lygina su `undefined` ir grąžina false.
    const platform = await this.platformUsers
      .createQueryBuilder('u')
      .addSelect(['u.passwordHash', 'u.mfaSecret'])
      .where('u.email = :email', { email })
      .getOne();
    if (platform) return { kind: 'platform', user: platform };

    const tenantUser = await this.users
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.tenant', 'tenant')
      .addSelect(['u.passwordHash', 'u.mfaSecret'])
      .where('u.email = :email', { email })
      .getOne();
    if (tenantUser) {
      return { kind: 'tenant', user: tenantUser, tenantSlug: tenantUser.tenant?.slug ?? '' };
    }
    return null;
  }

  private async resolveSubjectById(id: string, kind: 'platform' | 'tenant') {
    if (kind === 'platform') {
      const u = await this.platformUsers.findOne({ where: { id } });
      return u ? ({ kind: 'platform', user: u } as const) : null;
    }
    const u = await this.users.findOne({ where: { id }, relations: ['tenant'] });
    if (!u) return null;
    return { kind: 'tenant', user: u, tenantSlug: u.tenant?.slug ?? '' } as const;
  }

  private isLocked(subject: AuthSubject): boolean {
    return Boolean(subject.user.lockedUntil && subject.user.lockedUntil > new Date());
  }

  private async handleFailedLogin(subject: AuthSubject): Promise<void> {
    const max = this.env.getNumber('MAX_FAILED_LOGINS', 5);
    const lockoutMin = this.env.getNumber('LOCKOUT_DURATION_MINUTES', 15);
    const next = (subject.user.failedLoginCount ?? 0) + 1;
    const update: Partial<User | PlatformUser> = { failedLoginCount: next };
    if (next >= max) {
      update.lockedUntil = new Date(Date.now() + lockoutMin * 60_000);
    }
    if (subject.kind === 'platform') {
      await this.platformUsers.update({ id: subject.user.id }, update as Partial<PlatformUser>);
    } else {
      await this.users.update({ id: subject.user.id }, update as Partial<User>);
    }
  }

  private async resetFailedCounter(subject: AuthSubject): Promise<void> {
    if (subject.kind === 'platform') {
      await this.platformUsers.update(
        { id: subject.user.id },
        { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
      );
    } else {
      await this.users.update(
        { id: subject.user.id },
        { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
      );
    }
  }

  private parseTtlDays(value: string): number {
    const match = value.match(/^(\d+)([dhm])$/);
    if (!match) return 7;
    const [, num, unit] = match;
    const n = Number(num);
    if (unit === 'd') return n;
    if (unit === 'h') return n / 24;
    if (unit === 'm') return n / 1440;
    return 7;
  }
}
