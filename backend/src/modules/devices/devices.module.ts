import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';

import { Device } from './entities/device.entity';
import { DeviceCommand } from './entities/device-command.entity';
import { EnrollmentToken } from './entities/enrollment-token.entity';
import { Tenant } from '../tenants/entities/tenant.entity';

import { DevicesController } from './devices.controller';
import { DeviceCommandsController } from './device-commands.controller';
import { EnrollmentController } from './enrollment.controller';
import { DevicesService } from './devices.service';
import { DeviceCommandsProcessor } from './device-commands.processor';
import { AmapiModule } from '../amapi/amapi.module';
import { AuditModule } from '../audit/audit.module';
import { EnvService } from '../../config/env.validation';

@Module({
  imports: [
    TypeOrmModule.forFeature([Device, DeviceCommand, EnrollmentToken, Tenant]),
    BullModule.forRootAsync({
      inject: [EnvService],
      useFactory: (env: EnvService) => {
        const url = new URL(env.getOrThrow('REDIS_URL'));
        return {
          connection: {
            host: url.hostname,
            port: Number(url.port || 6379),
            password: url.password || undefined,
          },
        };
      },
    }),
    BullModule.registerQueue({ name: 'device-commands' }),
    AmapiModule,
    AuditModule,
  ],
  controllers: [DevicesController, DeviceCommandsController, EnrollmentController],
  providers: [DevicesService, DeviceCommandsProcessor],
  exports: [DevicesService],
})
export class DevicesModule {}
