import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppCatalogEntry, InstallType } from './entities/app-catalog-entry.entity';

export interface UpsertAppDto {
  packageName: string;
  displayName?: string;
  iconUrl?: string;
  installType?: InstallType;
  defaultPermissionPolicy?: 'GRANT' | 'DENY' | 'PROMPT';
  notes?: string;
}

@Injectable()
export class AppsService {
  constructor(
    @InjectRepository(AppCatalogEntry) private readonly repo: Repository<AppCatalogEntry>,
  ) {}

  list(): Promise<AppCatalogEntry[]> {
    return this.repo.find({ order: { displayName: 'ASC' } });
  }

  async create(dto: UpsertAppDto): Promise<AppCatalogEntry> {
    const existing = await this.repo.findOne({ where: { packageName: dto.packageName } });
    if (existing) throw new ConflictException('Programa su tokiu paketu jau egzistuoja');
    return this.repo.save(
      this.repo.create({
        packageName: dto.packageName,
        displayName: dto.displayName ?? dto.packageName,
        iconUrl: dto.iconUrl ?? null,
        installType: dto.installType ?? 'AVAILABLE',
        defaultPermissionPolicy: dto.defaultPermissionPolicy ?? 'PROMPT',
        notes: dto.notes ?? null,
      }),
    );
  }

  async update(id: string, dto: Partial<UpsertAppDto>): Promise<AppCatalogEntry> {
    const a = await this.repo.findOne({ where: { id } });
    if (!a) throw new NotFoundException('Programa nerasta');
    Object.assign(a, dto);
    return this.repo.save(a);
  }

  async delete(id: string): Promise<void> {
    const res = await this.repo.delete({ id });
    if (!res.affected) throw new NotFoundException('Programa nerasta');
  }
}
