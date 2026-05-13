import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';

import { User, TenantRole } from '../../users/entities/user.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { SsoConfig } from './entities/sso-config.entity';
import { GroupMappingService } from './group-mapping.service';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { PasswordService } from '../password.service';

export interface EntraClaims {
  /** Vartotojo email (`email` arba `preferred_username` claim) */
  email: string;
  /** Pilnas vardas iš `name` claim'o */
  name: string | null;
  /** Entra ID security group object IDs (`groups` claim) */
  groups: string[];
  /** `amr` claim'as — autentifikacijos metodai (`pwd`, `mfa`, `mfacert`, `otp`) */
  amr: string[];
  /** Entra ID directory (tenant) ID — `tid` */
  entraTenantId: string;
  /** Vartotojo Entra ID UUID — `oid` (ne `sub`, kad būtų stabilus per app'us) */
  entraUserId: string;
}

export interface JitProvisionResult {
  user: User;
  tenantSlug: string;
  isNew: boolean;
  /** Ar SSO claim'as patvirtino MFA (`mfa` ar `mfacert` `amr`) */
  mfaSatisfied: boolean;
}

/**
 * Just-In-Time vartotojų kūrimas iš Entra ID SSO claim'ų.
 *
 * Logika (FOLLOWUP.md §4.1):
 *  1. Ieškom egzistuojančio vartotojo per email
 *  2. Jei yra — update lastLoginAt + (opt.) role iš group mapping
 *  3. Jei nėra — patikrinam:
 *     - `jitProvisioning=true` config'e
 *     - vartotojas priklauso bent vienai `allowedGroups` grupei
 *     - group mapping randa tenant'ą (arba naudojam `defaultTenantSlug`)
 *  4. Sukuriam User su nurodyta role
 *
 * SUPER_ADMIN per SSO NIEKADA nekuriamas — sąmoningas apribojimas
 * (break-glass paskyra turi būti pasiekiama net jei Entra ID neveikia).
 */
@Injectable()
export class JitProvisioningService {
  private readonly logger = new Logger(JitProvisioningService.name);

  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Tenant)
    private readonly tenants: Repository<Tenant>,
    private readonly groupMapping: GroupMappingService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
  ) {}

  /**
   * Pagrindinis entry point'as — provision'ina arba atnaujina vartotoją.
   */
  async provisionOrUpdate(
    claims: EntraClaims,
    config: SsoConfig,
    sourceIp: string,
    userAgent: string | null,
  ): Promise<JitProvisionResult> {
    const mfaSatisfied = this.isMfaSatisfied(claims.amr);

    // 1) Allowed groups patikra — saugumas: jei vartotojas nepriklauso
    //    leistinai grupei (kai sąrašas nustatytas) — 403
    if (config.allowedGroups.length > 0) {
      const intersection = claims.groups.filter((g) => config.allowedGroups.includes(g));
      if (intersection.length === 0) {
        await this.audit.log({
          action: AuditAction.SSO_DISALLOWED_GROUP,
          resourceType: 'auth',
          resourceId: null,
          actorUserId: null,
          actorEmail: claims.email,
          tenantSlug: null,
          ip: sourceIp,
          userAgent,
          success: false,
          errorMessage: `Vartotojas nepriklauso leistinoms grupėms (groups=${claims.groups.join(',')})`,
        });
        throw new ForbiddenException(
          'Jūsų Entra ID paskyra nėra leistinoje SSO grupėje. Susisiekite su MDM administratoriumi.',
        );
      }
    }

    // 2) Egzistuojančio vartotojo paieška
    const existing = await this.users.findOne({
      where: { email: claims.email.toLowerCase() },
      relations: ['tenant'],
    });

    if (existing) {
      return this.updateExisting(existing, claims, sourceIp, userAgent, mfaSatisfied);
    }

    // 3) JIT kūrimas — tik jei aktyvuotas
    if (!config.jitProvisioning) {
      await this.audit.log({
        action: AuditAction.LOGIN_SSO_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: claims.email,
        tenantSlug: null,
        ip: sourceIp,
        userAgent,
        success: false,
        errorMessage: 'Vartotojas nerastas ir JIT provisioning išjungtas',
      });
      throw new ForbiddenException(
        'Jūsų paskyra MDM sistemoje neegzistuoja. Susisiekite su administratoriumi.',
      );
    }

    return this.createNew(claims, config, sourceIp, userAgent, mfaSatisfied);
  }

  /**
   * Egzistuojantis vartotojas — atnaujinam lastLoginAt ir (jei pasikeitė
   * group mapping) — rolę. Email nekeičia (tai unique key).
   */
  private async updateExisting(
    user: User,
    claims: EntraClaims,
    sourceIp: string,
    userAgent: string | null,
    mfaSatisfied: boolean,
  ): Promise<JitProvisionResult> {
    const mappings = await this.groupMapping.findByGroupIds(claims.groups);
    // Filtruojam tik tas, kurios sutampa su vartotojo tenant'u
    const userTenantMappings = mappings.filter(
      (m) => m.tenantSlug === (user.tenant?.slug ?? ''),
    );

    const resolved = this.groupMapping.resolveRole(userTenantMappings);
    let roleChanged = false;

    if (resolved && resolved.role !== user.role) {
      const beforeRole = user.role;
      await this.users.update(
        { id: user.id },
        { role: resolved.role, lastLoginAt: new Date(), failedLoginCount: 0 },
      );
      user.role = resolved.role;
      roleChanged = true;

      await this.audit.log({
        action: AuditAction.SSO_USER_ROLE_UPDATED,
        resourceType: 'user',
        resourceId: user.id,
        actorUserId: user.id,
        actorEmail: user.email,
        tenantSlug: user.tenant?.slug ?? null,
        ip: sourceIp,
        userAgent,
        success: true,
        beforeJson: { role: beforeRole },
        afterJson: { role: resolved.role },
      });
    } else {
      await this.users.update({ id: user.id }, { lastLoginAt: new Date(), failedLoginCount: 0 });
    }

    if (!roleChanged) {
      await this.audit.log({
        action: AuditAction.SSO_USER_PROVISIONED,
        resourceType: 'user',
        resourceId: user.id,
        actorUserId: user.id,
        actorEmail: user.email,
        tenantSlug: user.tenant?.slug ?? null,
        ip: sourceIp,
        userAgent,
        success: true,
      });
    }

    return {
      user,
      tenantSlug: user.tenant?.slug ?? '',
      isNew: false,
      mfaSatisfied,
    };
  }

  /**
   * Naujo vartotojo kūrimas. Pasirenkam tenant'ą + rolę iš group mapping'o,
   * arba krentam į `defaultTenantSlug` + `defaultRole` jei mapping'as nerastas.
   */
  private async createNew(
    claims: EntraClaims,
    config: SsoConfig,
    sourceIp: string,
    userAgent: string | null,
    mfaSatisfied: boolean,
  ): Promise<JitProvisionResult> {
    const mappings = await this.groupMapping.findByGroupIds(claims.groups);
    const resolved = this.groupMapping.resolveRole(mappings);

    const tenantSlug = resolved?.tenantSlug ?? config.defaultTenantSlug;
    const role: TenantRole = resolved?.role ?? config.defaultRole;

    if (!tenantSlug) {
      await this.audit.log({
        action: AuditAction.LOGIN_SSO_FAILED,
        resourceType: 'auth',
        resourceId: null,
        actorUserId: null,
        actorEmail: claims.email,
        tenantSlug: null,
        ip: sourceIp,
        userAgent,
        success: false,
        errorMessage:
          'Nepavyko nustatyti tenant\'o — nei group mapping\'as, nei default_tenant_slug nenurodytas',
      });
      throw new InternalServerErrorException(
        'SSO konfigūracija nepilna — nenustatytas tenant\'as. Susisiekite su administratoriumi.',
      );
    }

    const tenant = await this.tenants.findOne({ where: { slug: tenantSlug } });
    if (!tenant) {
      throw new InternalServerErrorException(
        `Konfigūracijoje nurodytas tenant'as nerastas: ${tenantSlug}`,
      );
    }

    // SSO vartotojai neturi lokalaus slaptažodžio — bet password_hash NOT NULL.
    // Sukuriam atsitiktinį hash'ą, kuriuo niekas niekada negalės prisijungti
    // (random bytes ilgesni už realų slaptažodį, base64-bcrypt'inti).
    const randomPlaceholder = randomBytes(48).toString('base64url');
    const placeholderHash = await this.passwords.hash(randomPlaceholder);

    const created = await this.users.save(
      this.users.create({
        tenantId: tenant.id,
        email: claims.email.toLowerCase(),
        fullName: claims.name ?? claims.email,
        role,
        passwordHash: placeholderHash,
        passwordHistory: [],
        passwordChangedAt: null,
        // MFA per Entra ID — lokalus TOTP nereikalingas SSO vartotojams
        mfaSecret: null,
        mfaPendingActivation: false,
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        isActive: true,
      }),
    );
    created.tenant = tenant;

    await this.audit.log({
      action: AuditAction.SSO_JIT_USER_CREATED,
      resourceType: 'user',
      resourceId: created.id,
      actorUserId: created.id,
      actorEmail: created.email,
      tenantSlug: tenant.slug,
      ip: sourceIp,
      userAgent,
      success: true,
      afterJson: {
        email: created.email,
        role: created.role,
        tenantSlug: tenant.slug,
        entraUserId: claims.entraUserId,
        entraTenantId: claims.entraTenantId,
        groups: claims.groups,
      },
    });

    this.logger.log(
      `JIT user'is sukurtas: ${created.email} → ${tenant.slug} / ${role}`,
    );

    return {
      user: created,
      tenantSlug: tenant.slug,
      isNew: true,
      mfaSatisfied,
    };
  }

  /**
   * Entra ID `amr` claim'as nurodo, kokie auth metodai panaudoti:
   *  - `pwd` — slaptažodis (vienas faktorius)
   *  - `mfa` — multifactor (pasitikim — TOTP MDM lygmenyje praleidžiamas)
   *  - `mfacert` — sertifikatas + faktorius
   *  - `otp` — vienkartinis kodas (laikomas MFA)
   *  - `fido` — passkey (laikomas MFA)
   */
  private isMfaSatisfied(amr: string[]): boolean {
    if (!Array.isArray(amr)) return false;
    const mfaIndicators = ['mfa', 'mfacert', 'otp', 'fido', 'wia', 'rsa'];
    return amr.some((m) => mfaIndicators.includes(m.toLowerCase()));
  }
}
