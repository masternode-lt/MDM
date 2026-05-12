import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { randomBytes, randomUUID } from 'crypto';
import { IAmapiService } from './amapi.interface';
import {
  AmapiCommandResult,
  AmapiDevice,
  AmapiEnrollmentToken,
  AmapiQrPayload,
} from './types';
import { EnvService } from '../../config/env.validation';

/**
 * MockAmapiService — pilnai veikianti Google AMAPI imitacija (ADR-002).
 *
 * State persistencija per Redis (kad išgyventų container restart):
 *  - `amapi:mock:<slug>:devices` (Hash, device.name → device JSON)
 *  - `amapi:mock:<slug>:enrollments` (Hash, token.value → token JSON)
 *  - `amapi:mock:<slug>:policies` (Hash, policy.id → JSON)
 *
 * Komandos: padeda į `amapi:mock:cmd-queue` (List), 2–5 sek delay
 * simuliuoja realų AMAPI atsiliepimo laiką.
 */
@Injectable()
export class MockAmapiService implements IAmapiService, OnModuleInit {
  private readonly logger = new Logger(MockAmapiService.name);
  private redis!: Redis;

  // Fake enterprise ID
  private readonly enterpriseId = 'LC0000000000';
  // Fake DPC signature checksum (Google "Android Device Policy" production checksum
  // pagal AMAPI dokumentaciją — viešas, ne paslaptis)
  private readonly dpcSignatureChecksum = 'I5YvS0O5hXY46mb01BlRjq4oJJGs2kuRrowKEAEqQ5o';

  constructor(private readonly env: EnvService) {}

  onModuleInit(): void {
    this.redis = new Redis(this.env.getOrThrow('REDIS_URL'), {
      keyPrefix: '',
      lazyConnect: true,
    });
    this.redis.connect().catch((err) => this.logger.warn(`Redis connect: ${err.message}`));
    this.logger.log('MockAmapiService aktyvuotas (in-memory + Redis state)');
  }

  async createEnrollmentToken(req: {
    tenantSlug: string;
    policyId: string | null;
    oneTime: boolean;
    ttlMinutes: number;
  }): Promise<AmapiEnrollmentToken> {
    const id = randomUUID();
    const tokenValue = randomBytes(24).toString('base64url');
    const expires = new Date(Date.now() + req.ttlMinutes * 60_000);

    const qrPayload: AmapiQrPayload = {
      'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME':
        'com.google.android.apps.work.clouddpc/.receivers.CloudDeviceAdminReceiver',
      'android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM':
        this.dpcSignatureChecksum,
      'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION':
        'https://play.google.com/managed/downloadManagingApp?identifier=setup',
      'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': {
        'com.google.android.apps.work.clouddpc.EXTRA_ENROLLMENT_TOKEN': tokenValue,
      },
    };

    const token: AmapiEnrollmentToken = {
      name: `enterprises/${this.enterpriseId}/enrollmentTokens/${id}`,
      value: tokenValue,
      expirationTimestamp: expires.toISOString(),
      qrPayload,
      enrollmentTokenUrl: `https://enterprise.google.com/android/enroll?et=${tokenValue}`,
    };

    await this.redis
      .hset(
        `amapi:mock:${req.tenantSlug}:enrollments`,
        tokenValue,
        JSON.stringify({ ...token, policyId: req.policyId, oneTime: req.oneTime, usedAt: null }),
      )
      .catch((err) => this.logger.warn(`Redis hset: ${err.message}`));

    return token;
  }

  async listDevices(tenantSlug: string): Promise<AmapiDevice[]> {
    const raw = await this.redis.hvals(`amapi:mock:${tenantSlug}:devices`).catch(() => [] as string[]);
    return raw.map((s) => JSON.parse(s) as AmapiDevice);
  }

  async getDevice(tenantSlug: string, amapiName: string): Promise<AmapiDevice | null> {
    const raw = await this.redis.hget(`amapi:mock:${tenantSlug}:devices`, amapiName);
    return raw ? (JSON.parse(raw) as AmapiDevice) : null;
  }

  async issueCommand(req: {
    tenantSlug: string;
    deviceAmapiName: string;
    commandType: string;
    params: Record<string, unknown>;
  }): Promise<AmapiCommandResult> {
    // Simuliuoja 2–5 sek delay (kad atrodytų kaip realus AMAPI)
    const delay = 2000 + Math.floor(Math.random() * 3000);
    await new Promise((res) => setTimeout(res, delay));

    const operationName = `enterprises/${this.enterpriseId}/devices/${encodeURIComponent(req.deviceAmapiName)}/operations/${randomUUID()}`;
    this.logger.log(
      `[MOCK AMAPI] Komanda ${req.commandType} įvykdyta įrenginiui ${req.deviceAmapiName} (${delay} ms)`,
    );

    // Atnaujinam mock device būseną
    if (req.commandType === 'WIPE' || req.commandType === 'RELINQUISH_OWNERSHIP') {
      await this.redis
        .hdel(`amapi:mock:${req.tenantSlug}:devices`, req.deviceAmapiName)
        .catch(() => undefined);
    }

    return {
      operationName,
      payload: {
        done: true,
        response: {
          '@type': `type.googleapis.com/google.android.devicemanagement.v1.${req.commandType}Response`,
          executedAt: new Date().toISOString(),
          mock: true,
        },
      },
    };
  }

  async upsertPolicy(req: {
    tenantSlug: string;
    policyId: string;
    amapiPolicy: Record<string, unknown>;
  }): Promise<{ name: string; version: number }> {
    const name = `enterprises/${this.enterpriseId}/policies/${req.policyId}`;
    const existing = await this.redis
      .hget(`amapi:mock:${req.tenantSlug}:policies`, req.policyId)
      .catch(() => null);
    const version = existing ? (JSON.parse(existing).version ?? 1) + 1 : 1;

    await this.redis
      .hset(
        `amapi:mock:${req.tenantSlug}:policies`,
        req.policyId,
        JSON.stringify({ name, version, policy: req.amapiPolicy, updatedAt: new Date().toISOString() }),
      )
      .catch((err) => this.logger.warn(`Redis hset policy: ${err.message}`));

    return { name, version };
  }
}
