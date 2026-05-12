import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Policy } from './entities/policy.entity';
import { CreatePolicyDto } from './dto/create-policy.dto';
import { UpdatePolicyDto } from './dto/update-policy.dto';
import { PolicyBuilderService } from './policy-builder.service';

@Injectable()
export class PoliciesService {
  constructor(
    @InjectRepository(Policy) private readonly policies: Repository<Policy>,
    private readonly builder: PolicyBuilderService,
  ) {}

  list(): Promise<Policy[]> {
    return this.policies.find({ order: { createdAt: 'DESC' } });
  }

  async findById(id: string): Promise<Policy> {
    const p = await this.policies.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Politika nerasta');
    return p;
  }

  async create(dto: CreatePolicyDto, actorUserId: string): Promise<Policy> {
    const draft = this.policies.create({
      name: dto.name,
      description: dto.description ?? null,
      kioskMode: dto.kioskMode ?? false,
      kioskApp: dto.kioskApp ?? null,
      allowedApps: (dto.allowedApps ?? []) as Policy['allowedApps'],
      blockedFeatures: (dto.blockedFeatures ?? {}) as Policy['blockedFeatures'],
      passwordPolicy: (dto.passwordPolicy ?? {}) as Policy['passwordPolicy'],
      updatePolicy: (dto.updatePolicy ?? {}) as Policy['updatePolicy'],
      networkPolicy: (dto.networkPolicy ?? {}) as Policy['networkPolicy'],
      version: 1,
      createdBy: actorUserId,
    });
    draft.rawAmapiJson = this.builder.build(draft);
    return this.policies.save(draft);
  }

  async update(id: string, dto: UpdatePolicyDto): Promise<Policy> {
    const p = await this.findById(id);
    Object.assign(p, dto);
    p.version += 1;
    p.rawAmapiJson = this.builder.build(p);
    return this.policies.save(p);
  }

  async delete(id: string): Promise<void> {
    const res = await this.policies.delete({ id });
    if (!res.affected) throw new NotFoundException('Politika nerasta');
  }
}
