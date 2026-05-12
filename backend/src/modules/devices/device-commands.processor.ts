import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bullmq';
import { DeviceCommand } from './entities/device-command.entity';
import { Device } from './entities/device.entity';
import { AMAPI_SERVICE, IAmapiService } from '../amapi/amapi.interface';

interface CommandJob {
  commandId: string;
  deviceId: string;
  tenantSlug: string;
}

/**
 * BullMQ processor'ius įrenginių komandoms (ADR-004).
 *
 * Vykdo komandą per AMAPI service'ą (mock arba real), atnaujina
 * `device_commands.status`, fiksuoja rezultatą.
 */
@Processor('device-commands')
export class DeviceCommandsProcessor extends WorkerHost {
  private readonly logger = new Logger(DeviceCommandsProcessor.name);

  constructor(
    @InjectRepository(DeviceCommand) private readonly commands: Repository<DeviceCommand>,
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @Inject(AMAPI_SERVICE) private readonly amapi: IAmapiService,
  ) {
    super();
  }

  async process(job: Job<CommandJob>): Promise<void> {
    const { commandId, deviceId, tenantSlug } = job.data;
    const command = await this.commands.findOne({ where: { id: commandId } });
    const device = await this.devices.findOne({ where: { id: deviceId } });
    if (!command || !device) {
      this.logger.warn(`Komanda/įrenginys nerasti: ${commandId} / ${deviceId}`);
      return;
    }

    await this.commands.update({ id: commandId }, { status: 'IN_PROGRESS' });

    try {
      const result = await this.amapi.issueCommand({
        tenantSlug,
        deviceAmapiName: device.amapiName ?? '',
        commandType: command.commandType,
        params: command.params,
      });
      await this.commands.update({ id: commandId }, {
        status: 'SUCCESS',
        amapiOperationName: result.operationName,
        result: result.payload ?? null,
        executedAt: new Date(),
      } as any);
      this.logger.log(`Komanda ${command.commandType} įvykdyta: ${commandId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await this.commands.update(
        { id: commandId },
        {
          status: 'FAILED',
          errorMessage: msg,
          executedAt: new Date(),
        },
      );
      throw err; // BullMQ retry'inimui
    }
  }
}
