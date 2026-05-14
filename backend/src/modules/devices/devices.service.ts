import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import QRCode from 'qrcode';

import { Device } from './entities/device.entity';
import { DeviceCommand } from './entities/device-command.entity';
import { EnrollmentToken } from './entities/enrollment-token.entity';
import { CreateDeviceDto } from './dto/create-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import { DeviceCommandDto } from './dto/device-command.dto';
import { CreateEnrollmentTokenDto, BulkEnrollmentTokenDto } from './dto/enrollment-token.dto';
import { AMAPI_SERVICE, IAmapiService } from '../amapi/amapi.interface';
import { TenantContextService } from '../tenant-context/tenant-context.service';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @InjectRepository(DeviceCommand) private readonly commands: Repository<DeviceCommand>,
    @InjectRepository(EnrollmentToken) private readonly tokens: Repository<EnrollmentToken>,
    @InjectQueue('device-commands') private readonly commandQueue: Queue,
    @Inject(AMAPI_SERVICE) private readonly amapi: IAmapiService,
    private readonly tenantCtx: TenantContextService,
  ) {}

  list(tenantSlug: string): Promise<Device[]> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    return this.tenantCtx.runWithSchema(schema, async (em) =>
      em.getRepository(Device).find({ where: { tenantSlug }, order: { createdAt: 'DESC' } }),
    );
  }

  async findById(tenantSlug: string, id: string): Promise<Device> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    const d = await this.tenantCtx.runWithSchema(schema, async (em) =>
      em.getRepository(Device).findOne({ where: { id, tenantSlug } }),
    );
    if (!d) throw new NotFoundException('Įrenginys nerastas');
    return d;
  }

  async create(tenantSlug: string, dto: CreateDeviceDto): Promise<Device> {
    return this.devices.save(
      this.devices.create({
        tenantSlug,
        imei: dto.imei ?? null,
        serialNumber: dto.serialNumber ?? null,
        model: dto.model,
        manufacturer: dto.manufacturer ?? null,
        enrollmentState: 'PENDING',
        complianceState: 'UNKNOWN',
        notes: dto.notes ?? null,
        tags: [],
      }),
    );
  }

  /**
   * BUG-013: Įrenginio atnaujinimas. Veikia per tenant context'ą, kad
   * pakeitimai patektų į tenant'o schemos `devices` lentelę.
   */
  async update(tenantSlug: string, id: string, dto: UpdateDeviceDto): Promise<Device> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    return this.tenantCtx.runWithSchema(schema, async (em) => {
      const repo = em.getRepository(Device);
      const device = await repo.findOne({ where: { id, tenantSlug } });
      if (!device) throw new NotFoundException('Įrenginys nerastas');

      if (dto.model !== undefined) device.model = dto.model;
      if (dto.manufacturer !== undefined) device.manufacturer = dto.manufacturer;
      if (dto.notes !== undefined) device.notes = dto.notes;
      if (dto.tags !== undefined) device.tags = dto.tags;
      if (dto.policyId !== undefined) device.policyId = dto.policyId;
      if (dto.enrollmentState !== undefined) device.enrollmentState = dto.enrollmentState;
      if (dto.complianceState !== undefined) device.complianceState = dto.complianceState;

      return repo.save(device);
    });
  }

  /**
   * BUG-013: Įrenginio pašalinimas. Tenant context'as — DB CASCADE pašalins
   * device_commands per FK.
   */
  async delete(tenantSlug: string, id: string): Promise<void> {
    const schema = TenantContextService.schemaFromSlug(tenantSlug);
    await this.tenantCtx.runWithSchema(schema, async (em) => {
      const repo = em.getRepository(Device);
      const res = await repo.delete({ id, tenantSlug });
      if (!res.affected) throw new NotFoundException('Įrenginys nerastas');
    });
  }

  async issueCommand(
    tenantSlug: string,
    deviceId: string,
    dto: DeviceCommandDto,
    actorUserId: string,
  ): Promise<DeviceCommand> {
    const device = await this.findById(tenantSlug, deviceId);
    const command = await this.commands.save(
      this.commands.create({
        deviceId: device.id,
        commandType: dto.commandType,
        params: dto.params ?? {},
        requestedBy: actorUserId,
        status: 'PENDING',
      }),
    );
    await this.commandQueue.add(
      'execute-command',
      { commandId: command.id, deviceId: device.id, tenantSlug },
      {
        attempts: 5,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );
    this.logger.log(`Komanda ${dto.commandType} pridėta į eilę įrenginiui ${device.id}`);
    return command;
  }

  listCommands(tenantSlug: string, deviceId: string): Promise<DeviceCommand[]> {
    return this.commands.find({
      where: { deviceId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async createEnrollmentToken(
    tenantSlug: string,
    dto: CreateEnrollmentTokenDto,
    actorUserId: string,
  ) {
    const ttl = dto.ttlMinutes ?? 60;
    const expiresAt = new Date(Date.now() + ttl * 60_000);

    const amapiToken = await this.amapi.createEnrollmentToken({
      tenantSlug,
      policyId: dto.policyId ?? null,
      oneTime: dto.oneTime ?? true,
      ttlMinutes: ttl,
    });

    const saved = await this.tokens.save(
      this.tokens.create({
        tokenValue: amapiToken.value,
        policyId: dto.policyId ?? null,
        oneTime: dto.oneTime ?? true,
        expiresAt,
        createdBy: actorUserId,
        qrPayload: amapiToken.qrPayload as unknown as Record<string, unknown>,
        batchId: null,
      }),
    );

    const qrDataUrl = await QRCode.toDataURL(JSON.stringify(amapiToken.qrPayload), {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 512,
    });

    return {
      id: saved.id,
      tokenValue: saved.tokenValue,
      expiresAt: saved.expiresAt,
      qrDataUrl,
      qrPayload: saved.qrPayload,
    };
  }

  async createBulkEnrollmentTokens(
    tenantSlug: string,
    dto: BulkEnrollmentTokenDto,
    actorUserId: string,
  ) {
    const batchId = randomUUID();
    const lines = dto.csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('imei'));
    const created = [];
    for (const line of lines) {
      const [imei, serial] = line.split(',').map((s) => s.trim());
      const device = await this.devices.save(
        this.devices.create({
          tenantSlug,
          imei: imei || null,
          serialNumber: serial || null,
          model: 'unknown',
          enrollmentState: 'PENDING',
        }),
      );
      const token = await this.createEnrollmentToken(
        tenantSlug,
        { policyId: dto.policyId, oneTime: true, ttlMinutes: 60 * 24 * 7 },
        actorUserId,
      );
      // Surišti su batch'u
      await this.tokens.update({ id: token.id }, { batchId });
      created.push({ deviceId: device.id, imei: device.imei, tokenId: token.id });
    }
    return { batchId, count: created.length, entries: created };
  }
}
