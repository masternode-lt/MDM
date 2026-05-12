import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant } from './entities/tenant.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantSchemaService } from './tenant-schema.service';
import { TenantContextService } from '../tenant-context/tenant-context.service';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(Tenant) private readonly tenants: Repository<Tenant>,
    private readonly schemaService: TenantSchemaService,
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

  list(): Promise<Tenant[]> {
    return this.tenants.find();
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
}
