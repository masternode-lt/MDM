import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';

import { OidcService } from './oidc.service';
import { GroupMappingService } from './group-mapping.service';
import { Public } from '../../../common/decorators/public.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser, AuthenticatedUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SsoConfig } from './entities/sso-config.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import {
  CreateGroupMappingDto,
  UpdateGroupMappingDto,
  UpdateSsoConfigDto,
} from './dto/group-mapping.dto';
import { OidcCallbackDto } from './dto/oidc-callback.dto';
import { OidcStartDto } from './dto/oidc-start.dto';

@ApiTags('auth-oidc')
@Controller('auth/oidc')
export class OidcController {
  constructor(
    private readonly oidc: OidcService,
    private readonly groupMappings: GroupMappingService,
    @InjectRepository(SsoConfig)
    private readonly configRepo: Repository<SsoConfig>,
    private readonly audit: AuditService,
  ) {}

  // ============ Login flow ============

  @Public()
  @Throttle({ login: { limit: 10, ttl: 60_000 } })
  @Get('start')
  @ApiOperation({
    summary: 'Pradeda Entra ID SSO autentifikaciją (redirect į login.microsoftonline.com)',
  })
  @ApiResponse({ status: 302, description: 'Redirect į Entra ID authorize endpoint\'ą' })
  async start(@Query() dto: OidcStartDto, @Res() res: Response) {
    const { url } = await this.oidc.startLogin(dto.returnTo ?? null);
    return res.redirect(url);
  }

  @Public()
  @Get('start.json')
  @ApiOperation({
    summary: 'Tas pats kaip /start, bet grąžina JSON su URL (testams / SPA)',
  })
  async startJson(@Query() dto: OidcStartDto) {
    return this.oidc.startLogin(dto.returnTo ?? null);
  }

  @Public()
  @Get('callback')
  @ApiOperation({ summary: 'Entra ID callback handler (redirect po prisijungimo)' })
  async callback(@Query() dto: OidcCallbackDto, @Req() req: Request, @Res() res: Response) {
    if (dto.error || !dto.code) {
      // Grąžinam front'ą su klaida — frontend rodo error message'ą
      const params = new URLSearchParams({
        error: dto.error ?? 'invalid_response',
        ...(dto.error_description ? { error_description: dto.error_description } : {}),
      });
      return res.redirect(`/login?${params.toString()}`);
    }

    const ip = req.ip ?? '0.0.0.0';
    const userAgent = req.headers['user-agent'] ?? null;

    const result = await this.oidc.handleCallback(dto.code, dto.state, { ip, userAgent });

    // Front'as gauna tokens'us per query string — SPA paima ir saugo
    // (alternatyva — set-cookie. Šiuo metu MDM access tokenas saugomas
    // localStorage'e, todėl query string. Refresh visada cookie/secure.)
    const params = new URLSearchParams({
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      tokenType: result.tokenType,
      expiresIn: String(result.expiresIn),
      returnTo: result.returnTo ?? '/dashboard',
    });
    return res.redirect(`/sso-finalize?${params.toString()}`);
  }

  @Public()
  @Post('callback.json')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'JSON-grąžinantis callback variantas (testams ir SPA)',
  })
  async callbackJson(@Body() dto: OidcCallbackDto, @Req() req: Request) {
    if (!dto.code) {
      return { error: dto.error ?? 'missing_code', error_description: dto.error_description };
    }
    const ip = req.ip ?? '0.0.0.0';
    const userAgent = req.headers['user-agent'] ?? null;
    return this.oidc.handleCallback(dto.code, dto.state, { ip, userAgent });
  }

  // ============ Admin endpoint'ai — SSO config'as ============

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @Get('config')
  @ApiOperation({ summary: 'Gauti dabartinę SSO konfigūraciją (be secret\'o)' })
  async getConfig() {
    const cfg = await this.oidc.getActiveConfig(false);
    // Visada grąžinam BENT ką nors (UI turi rodyti formą su empty/disabled state)
    if (!cfg) {
      const fallback = await this.configRepo.findOne({
        where: {},
        order: { updatedAt: 'DESC' } as any,
      });
      return this.sanitizeConfig(fallback);
    }
    return this.sanitizeConfig(cfg);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @Patch('config')
  @ApiOperation({ summary: 'Atnaujinti SSO konfigūraciją' })
  async updateConfig(
    @Body() dto: UpdateSsoConfigDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    // Vienas globalus config'as — paimam pirmą (sukurta migracijoje)
    const existing = await this.configRepo.findOne({ where: {} as any });
    if (!existing) {
      throw new Error('SSO config seed\'as nerastas (migracija nepilna)');
    }

    const before = {
      mode: existing.mode,
      tenantId: existing.tenantId,
      clientId: existing.clientId,
      redirectUri: existing.redirectUri,
      allowedGroups: existing.allowedGroups,
      jitProvisioning: existing.jitProvisioning,
      defaultRole: existing.defaultRole,
      defaultTenantSlug: existing.defaultTenantSlug,
      issuerUrl: existing.issuerUrl,
    };

    existing.mode = dto.mode ?? existing.mode;
    existing.tenantId = dto.tenantId ?? existing.tenantId;
    existing.clientId = dto.clientId ?? existing.clientId;
    existing.redirectUri = dto.redirectUri ?? existing.redirectUri;
    existing.allowedGroups = dto.allowedGroups ?? existing.allowedGroups;
    existing.jitProvisioning =
      dto.jitProvisioning !== undefined ? dto.jitProvisioning : existing.jitProvisioning;
    existing.defaultRole = dto.defaultRole ?? existing.defaultRole;
    existing.defaultTenantSlug = dto.defaultTenantSlug ?? existing.defaultTenantSlug;
    existing.issuerUrl = dto.issuerUrl ?? existing.issuerUrl;
    existing.updatedBy = user.sub;

    if (dto.clientSecret) {
      existing.clientSecretEncrypted = this.oidc.encryptSecret(dto.clientSecret);
    }

    const saved = await this.configRepo.save(existing);

    await this.audit.log({
      action: AuditAction.SSO_CONFIG_UPDATED,
      resourceType: 'sso_config',
      resourceId: saved.id,
      actorUserId: user.sub,
      actorEmail: user.email,
      tenantSlug: null,
      ip: req.ip ?? '0.0.0.0',
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      beforeJson: before,
      afterJson: {
        mode: saved.mode,
        tenantId: saved.tenantId,
        clientId: saved.clientId,
        redirectUri: saved.redirectUri,
        allowedGroups: saved.allowedGroups,
        jitProvisioning: saved.jitProvisioning,
        defaultRole: saved.defaultRole,
        defaultTenantSlug: saved.defaultTenantSlug,
        issuerUrl: saved.issuerUrl,
        clientSecretChanged: Boolean(dto.clientSecret),
      },
    });

    return this.sanitizeConfig(saved);
  }

  // ============ Group mappings ============

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @Get('group-mappings')
  @ApiOperation({ summary: 'Sąrašas Entra ID group → MDM role mapping\'ų' })
  async listMappings() {
    return this.groupMappings.list();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @Post('group-mappings')
  @ApiOperation({ summary: 'Sukurti naują group mapping\'ą' })
  async createMapping(
    @Body() dto: CreateGroupMappingDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.groupMappings.create(
      dto,
      user,
      req.ip ?? '0.0.0.0',
      req.headers['user-agent'] ?? null,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @Patch('group-mappings/:id')
  @ApiOperation({ summary: 'Atnaujinti egzistuojantį mapping\'ą' })
  async updateMapping(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateGroupMappingDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.groupMappings.update(
      id,
      dto,
      user,
      req.ip ?? '0.0.0.0',
      req.headers['user-agent'] ?? null,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @Delete('group-mappings/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ištrinti mapping\'ą' })
  async deleteMapping(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    await this.groupMappings.remove(
      id,
      user,
      req.ip ?? '0.0.0.0',
      req.headers['user-agent'] ?? null,
    );
  }

  // ============ Helper'iai ============

  private sanitizeConfig(cfg: SsoConfig | null) {
    if (!cfg) {
      return {
        mode: 'disabled',
        tenantId: null,
        clientId: null,
        redirectUri: null,
        allowedGroups: [],
        jitProvisioning: true,
        defaultRole: 'TENANT_VIEWER',
        defaultTenantSlug: null,
        issuerUrl: null,
        clientSecretSet: false,
      };
    }
    return {
      id: cfg.id,
      mode: cfg.mode,
      tenantId: cfg.tenantId,
      clientId: cfg.clientId,
      redirectUri: cfg.redirectUri,
      allowedGroups: cfg.allowedGroups,
      jitProvisioning: cfg.jitProvisioning,
      defaultRole: cfg.defaultRole,
      defaultTenantSlug: cfg.defaultTenantSlug,
      issuerUrl: cfg.issuerUrl,
      // `clientSecretEncrypted` neimti `select: false` jei tikslingai
      // įkrautas — bet sanitize'e visada flag'as
      clientSecretSet: Boolean((cfg as any).clientSecretEncrypted),
      updatedAt: cfg.updatedAt,
      updatedBy: cfg.updatedBy,
    };
  }
}
