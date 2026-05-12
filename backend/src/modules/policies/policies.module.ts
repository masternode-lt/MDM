import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Policy } from './entities/policy.entity';
import { PoliciesController } from './policies.controller';
import { PoliciesService } from './policies.service';
import { PolicyBuilderService } from './policy-builder.service';
import { PolicyValidatorService } from './policy-validator.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([Policy]), AuditModule],
  controllers: [PoliciesController],
  providers: [PoliciesService, PolicyBuilderService, PolicyValidatorService],
  exports: [PoliciesService, PolicyBuilderService, PolicyValidatorService],
})
export class PoliciesModule {}
