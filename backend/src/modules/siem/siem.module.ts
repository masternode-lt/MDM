import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SiemController } from './siem.controller';
import { SiemService } from './siem.service';
import { AuditForwardProcessor } from './processors/audit-forward.processor';
import { NoopSiemAdapter } from './adapters/noop.adapter';
import { SiemConfig } from './entities/siem-config.entity';
import { SiemForwardLog } from './entities/siem-forward-log.entity';
import { EnvService } from '../../config/env.validation';
import { EncryptionModule } from '../encryption/encryption.module';
import { TenantContextModule } from '../tenant-context/tenant-context.module';

/**
 * SIEM modulis — Microsoft Sentinel + FortiSIEM (sub-agent B) integracija.
 *
 * `@Global()`, kad `SiemService` būtų pasiekiamas iš `AuditService`
 * (kaip ir `EncryptionModule`, `AuditModule`).
 *
 * Naudoja `BullModule.registerQueue` du eilėms:
 *  - `audit-forward` — pagrindinė įvykių persiuntimo eilė
 *  - `siem-forward-dlq` — DLQ kai BullMQ retry'ai išseko
 *
 * BullMQ root connection paveldima iš `DevicesModule.forRootAsync()`
 * (BullModule yra global'us iš pirmojo `forRootAsync` kvietimo).
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([SiemConfig, SiemForwardLog]),
    BullModule.registerQueue(
      { name: 'audit-forward' },
      { name: 'siem-forward-dlq' },
    ),
    EncryptionModule,
    TenantContextModule,
  ],
  controllers: [SiemController],
  providers: [SiemService, AuditForwardProcessor, NoopSiemAdapter],
  exports: [SiemService],
})
export class SiemModule {}
