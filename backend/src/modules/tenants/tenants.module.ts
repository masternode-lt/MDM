import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from './entities/tenant.entity';
import { TenantsController } from './tenants.controller';
import { PlatformStatsController } from './platform-stats.controller';
import { TenantsService } from './tenants.service';
import { TenantSchemaService } from './tenant-schema.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([Tenant]), AuditModule],
  controllers: [TenantsController, PlatformStatsController],
  providers: [TenantsService, TenantSchemaService],
  exports: [TenantsService, TenantSchemaService],
})
export class TenantsModule {}
