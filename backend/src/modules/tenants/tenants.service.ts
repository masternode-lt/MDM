import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Tenant } from './entities/tenant.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantSchemaService } from './tenant-schema.service';
import { TenantContextService } from '../tenant-context/tenant-context.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';

export interface PlatformStats {
  totalTenants: number;
  activeTenants: number;
  totalUsers: number;
  totalDevices: number;
  totalAuditEntries: number;
}

export interface TenantListItem {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  schemaName: string;
  schemaVersion: number;
  isActive: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  userCount: number;
  deviceCount: number;
  auditRetentionDays: number;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    private readonly schemaService: TenantSchemaService,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateTenantDto): Promise<Tenant> {
    const existing = await this.tenants.findOne({ where: { slug: dto.slug } });
    if (existing) throw new ConflictException(`Tenant "${dto.slug}" jau egzistuoja`);

    const schemaName = TenantContextService.schemaFromSlug(dto.slug);
    const tenant = await this.tenants.save(
      this.tenants.create({
        slug: dto.slug,
        name: dto.name,
        description: dto.description ?? null,
        schemaName,
        schemaVersion: 1,
        isActive: true,
      }),
    );

    // Sukurti tenant schemą + lenteles + WORM REVOKE'us
    await this.schemaService.provisionTenantSchema(schemaName);
    this.logger.log(`Tenant'as "${dto.slug}" sukurtas schemoje ${schemaName}`);
    return tenant;
  }

  /**
   * Sąrašas tenant'ų su agregatais — frontend'as tikisi `status`, `userCount`,
   * `deviceCount` laukų (žr. frontend/src/types/tenant.ts).
   * Naudoja `Promise.allSettled` per-tenant — vienas pažeistas tenant'as
   * nesustabdo viso sąrašo.
   */
  async list(): Promise<TenantListItem[]> {
    const tenants = await this.tenants.find();
    return Promise.all(
      tenants.map(async (t) => {
        let userCount = 0;
        let deviceCount = 0;
        // SQL injection apsauga: schemaName turi atitikti pattern'ą
        if (/^tenant_[a-z0-9_]+$/.test(t.schemaName)) {
          try {
            const u = await this.dataSource.query(
              `SELECT COUNT(*)::int AS c FROM public.platform_users_in_tenant WHERE tenant_id = $1`,
              [t.id],
            );
            userCount = u[0]?.c ?? 0;
          } catch {
            /* ignoruoti */
          }
          try {
            const d = await this.dataSource.query(
              `SELECT COUNT(*)::int AS c FROM "${t.schemaName}".devices`,
            );
            deviceCount = d[0]?.c ?? 0;
          } catch {
            /* schema gali neturėti devices lentelės */
          }
        }
        return {
          id: t.id,
          slug: t.slug,
          name: t.name,
          description: t.description,
          schemaName: t.schemaName,
          schemaVersion: t.schemaVersion,
          isActive: t.isActive,
          status: t.isActive ? 'ACTIVE' : 'INACTIVE',
          userCount,
          deviceCount,
          auditRetentionDays: t.auditRetentionDays,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        };
      }),
    );
  }

  async findBySlug(slug: string): Promise<Tenant> {
    const t = await this.tenants.findOne({ where: { slug } });
    if (!t) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);
    return t;
  }

  async update(slug: string, dto: UpdateTenantDto): Promise<Tenant> {
    const t = await this.findBySlug(slug);
    Object.assign(t, dto);
    return this.tenants.save(t);
  }

  async getStats(slug: string): Promise<{ users: number; devices: number; policies: number }> {
    const t = await this.findBySlug(slug);
    return this.schemaService.collectStats(t.schemaName);
  }

  /**
   * BUG-003: Ištrina tenant'ą — drop'ina visą jo schemą + pašalina įrašą
   * iš platform_tenants. NIRA UNDO. Sukuria platform audit log įrašą.
   */
  async deleteTenant(slug: string): Promise<void> {
    const tenant = await this.tenants.findOne({ where: { slug } });
    if (!tenant) throw new NotFoundException(`Tenant'as "${slug}" nerastas`);

    // Drop'ina schemą (su CASCADE)
    await this.schemaService.dropTenantSchema(tenant.schemaName);
    // Pašalina iš platform_tenants
    await this.tenants.delete({ id: tenant.id });

    // Audit log į platform_audit_log (be tenant context'o, nes schemos jau nėra)
    await this.auditService.log({
      action: AuditAction.TENANT_DELETED,
      resourceType: 'tenant',
      resourceId: tenant.id,
      actorUserId: null,
      actorEmail: null,
      tenantSlug: null,
      ip: null,
      userAgent: null,
      success: true,
      beforeJson: { slug: tenant.slug, name: tenant.name, schemaName: tenant.schemaName },
      afterJson: null,
    });

    this.logger.warn(`Tenant'as "${slug}" (schema ${tenant.schemaName}) PAŠALINTAS`);
  }

  /**
   * BUG-006: Aggregate platform statistika (visi tenant'ai).
   * Iteruoja per visus tenant schemas; klaidą per atskirą tenant'ą ignoruoja
   * (best-effort), kad vienas pažeistas tenant'as nesutrukdytų agregatui.
   */
  async getPlatformStats(): Promise<PlatformStats> {
    const tenants = await this.tenants.find();
    let totalUsers = 0;
    let totalDevices = 0;
    let totalAuditEntries = 0;

    // platform-level audit įrašai
    try {
      const r = await this.dataSource.query(
        `SELECT COUNT(*)::int AS c FROM public.platform_audit_log`,
      );
      totalAuditEntries += r[0]?.c ?? 0;
    } catch (err) {
      this.logger.warn(
        `platform_audit_log count'as nepavyko: ${err instanceof Error ? err.message : err}`,
      );
    }

    // tenant-level metrikai
    for (const t of tenants) {
      // SQL injection apsauga: schemaName turi atitikti pattern'ą
      if (!/^tenant_[a-z0-9_]+$/.test(t.schemaName)) continue;

      try {
        const u = await this.dataSource.query(
          `SELECT COUNT(*)::int AS c FROM public.platform_users_in_tenant WHERE tenant_id = $1`,
          [t.id],
        );
        totalUsers += u[0]?.c ?? 0;
      } catch {
        /* ignoruoti */
      }
      try {
        const d = await this.dataSource.query(
          `SELECT COUNT(*)::int AS c FROM "${t.schemaName}".devices`,
        );
        totalDevices += d[0]?.c ?? 0;
      } catch {
        /* ignoruoti — schema gali neturėti lentelės */
      }
      try {
        const a = await this.dataSource.query(
          `SELECT COUNT(*)::int AS c FROM "${t.schemaName}".audit_log`,
        );
        totalAuditEntries += a[0]?.c ?? 0;
      } catch {
        /* ignoruoti */
      }
    }

    return {
      totalTenants: tenants.length,
      activeTenants: tenants.filter((t) => t.isActive).length,
      totalUsers,
      totalDevices,
      totalAuditEntries,
    };
  }
}
