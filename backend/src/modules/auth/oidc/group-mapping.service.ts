import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { SsoGroupMapping } from './entities/sso-group-mapping.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import {
  CreateGroupMappingDto,
  UpdateGroupMappingDto,
} from './dto/group-mapping.dto';
import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator';

/**
 * CRUD virš `sso_group_mappings`.
 *
 * Visi mutaciniai veiksmai logininami į `platform_audit_log` kaip
 * SECURITY_EVENT — kadangi rolių mapping'as yra prievilegijų eskalavimo
 * potencialus taškas (KSRA reikalavimas auditui).
 */
@Injectable()
export class GroupMappingService {
  constructor(
    @InjectRepository(SsoGroupMapping)
    private readonly mappings: Repository<SsoGroupMapping>,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<SsoGroupMapping[]> {
    return this.mappings.find({ order: { tenantSlug: 'ASC', entraGroupId: 'ASC' } });
  }

  async findByGroupIds(groupIds: string[]): Promise<SsoGroupMapping[]> {
    if (groupIds.length === 0) return [];
    return this.mappings.find({ where: { entraGroupId: In(groupIds) } });
  }

  async create(
    dto: CreateGroupMappingDto,
    actor: AuthenticatedUser,
    ip: string,
    userAgent: string | null,
  ): Promise<SsoGroupMapping> {
    const existing = await this.mappings.findOne({
      where: { entraGroupId: dto.entraGroupId, tenantSlug: dto.tenantSlug },
    });
    if (existing) {
      throw new ConflictException(
        `Mapping'as (${dto.entraGroupId}, ${dto.tenantSlug}) jau egzistuoja`,
      );
    }

    const entity = this.mappings.create({
      entraGroupId: dto.entraGroupId,
      tenantSlug: dto.tenantSlug,
      mdmRole: dto.mdmRole,
      description: dto.description ?? null,
      createdBy: actor.sub,
    });
    const saved = await this.mappings.save(entity);

    await this.audit.log({
      action: AuditAction.SSO_GROUP_MAPPING_CREATED,
      resourceType: 'sso_group_mapping',
      resourceId: saved.id,
      actorUserId: actor.sub,
      actorEmail: actor.email,
      tenantSlug: null, // platformos lygmens veiksmas
      ip,
      userAgent,
      success: true,
      afterJson: {
        entraGroupId: saved.entraGroupId,
        tenantSlug: saved.tenantSlug,
        mdmRole: saved.mdmRole,
      },
    });

    return saved;
  }

  async update(
    id: string,
    dto: UpdateGroupMappingDto,
    actor: AuthenticatedUser,
    ip: string,
    userAgent: string | null,
  ): Promise<SsoGroupMapping> {
    const before = await this.mappings.findOne({ where: { id } });
    if (!before) throw new NotFoundException('Mapping\'as nerastas');

    const updated = await this.mappings.save({
      ...before,
      mdmRole: dto.mdmRole ?? before.mdmRole,
      description: dto.description ?? before.description,
    });

    await this.audit.log({
      action: AuditAction.SSO_GROUP_MAPPING_UPDATED,
      resourceType: 'sso_group_mapping',
      resourceId: id,
      actorUserId: actor.sub,
      actorEmail: actor.email,
      tenantSlug: null,
      ip,
      userAgent,
      success: true,
      beforeJson: { mdmRole: before.mdmRole, description: before.description },
      afterJson: { mdmRole: updated.mdmRole, description: updated.description },
    });

    return updated;
  }

  async remove(
    id: string,
    actor: AuthenticatedUser,
    ip: string,
    userAgent: string | null,
  ): Promise<void> {
    const existing = await this.mappings.findOne({ where: { id } });
    if (!existing) throw new NotFoundException('Mapping\'as nerastas');

    await this.mappings.delete({ id });

    await this.audit.log({
      action: AuditAction.SSO_GROUP_MAPPING_DELETED,
      resourceType: 'sso_group_mapping',
      resourceId: id,
      actorUserId: actor.sub,
      actorEmail: actor.email,
      tenantSlug: null,
      ip,
      userAgent,
      success: true,
      beforeJson: {
        entraGroupId: existing.entraGroupId,
        tenantSlug: existing.tenantSlug,
        mdmRole: existing.mdmRole,
      },
    });
  }

  /**
   * Iš Entra ID grupių sąrašo nustato MDM rolę ir tenant'ą.
   * Pirmas mapping'as (deterministinis sortavimas pagal mažiausią
   * privilegiją -> didžiausią?) — pasirenkam STIPRIAUSIĄ rolę,
   * jei vartotojas yra keliose grupėse.
   */
  resolveRole(
    mappings: SsoGroupMapping[],
  ): { tenantSlug: string; role: SsoGroupMapping['mdmRole'] } | null {
    if (mappings.length === 0) return null;

    const rolePriority: Record<string, number> = {
      TENANT_VIEWER: 1,
      TENANT_OPERATOR: 2,
      TENANT_ADMIN: 3,
    };

    const sorted = [...mappings].sort(
      (a, b) => (rolePriority[b.mdmRole] ?? 0) - (rolePriority[a.mdmRole] ?? 0),
    );
    const best = sorted[0];
    return { tenantSlug: best.tenantSlug, role: best.mdmRole };
  }
}
