import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { google, androidmanagement_v1 } from 'googleapis';
import * as fs from 'fs';
import { IAmapiService } from './amapi.interface';
import {
  AmapiCommandResult,
  AmapiDevice,
  AmapiEnrollmentToken,
  AmapiQrPayload,
} from './types';
import { EnvService } from '../../config/env.validation';

/**
 * Realus AMAPI klientas (googleapis). Aktyvus tik kai `AMAPI_MODE=production`.
 *
 * Pastaba: ši klasė yra stub'as production setup'ui — pilnas veikimas
 * reikalauja Google Cloud projekto, service account JSON, AMAPI API
 * enablinimo bei `enterprises.create` flow (žr. docs/diegimas.md).
 *
 * Sąmoningai NEPRIKLAUSO nuo Mock servico (atskiri implementacijos
 * kontraktai per `IAmapiService`).
 */
@Injectable()
export class RealAmapiService implements IAmapiService, OnModuleInit {
  private readonly logger = new Logger(RealAmapiService.name);
  private client!: androidmanagement_v1.Androidmanagement;
  private enterpriseName!: string;
  private readonly dpcSignatureChecksum =
    'I5YvS0O5hXY46mb01BlRjq4oJJGs2kuRrowKEAEqQ5o';

  constructor(private readonly env: EnvService) {}

  async onModuleInit(): Promise<void> {
    // Aktyvuojam tik production režime — kitu atveju klasė nebus naudojama (AmapiProvider factory)
    if (this.env.get<string>('AMAPI_MODE') !== 'production') {
      this.logger.debug('RealAmapiService init praleistas (AMAPI_MODE!=production)');
      return;
    }
    const saPath = this.env.get<string>('AMAPI_SERVICE_ACCOUNT_JSON_PATH');
    if (!saPath || !fs.existsSync(saPath)) {
      throw new Error(
        `AMAPI service account nerastas (${saPath}). Production režimui būtinas SA JSON.`,
      );
    }
    const auth = new google.auth.GoogleAuth({
      keyFile: saPath,
      scopes: ['https://www.googleapis.com/auth/androidmanagement'],
    });
    this.client = google.androidmanagement({ version: 'v1', auth });
    this.enterpriseName = this.env.getOrThrow<string>('AMAPI_ENTERPRISE_NAME');
    this.logger.log(`RealAmapiService aktyvuotas, enterprise=${this.enterpriseName}`);
  }

  async createEnrollmentToken(req: {
    tenantSlug: string;
    policyId: string | null;
    oneTime: boolean;
    ttlMinutes: number;
  }): Promise<AmapiEnrollmentToken> {
    const duration = `${req.ttlMinutes * 60}s`;
    const policyName = req.policyId ? `${this.enterpriseName}/policies/${req.policyId}` : undefined;

    const resp = await this.client.enterprises.enrollmentTokens.create({
      parent: this.enterpriseName,
      requestBody: {
        duration,
        oneTimeOnly: req.oneTime,
        policyName,
      },
    });

    const token = resp.data;
    if (!token.value || !token.name) {
      throw new Error('AMAPI grąžino tuščią enrollment token');
    }

    const qrPayload: AmapiQrPayload = {
      'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME':
        'com.google.android.apps.work.clouddpc/.receivers.CloudDeviceAdminReceiver',
      'android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM':
        this.dpcSignatureChecksum,
      'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION':
        'https://play.google.com/managed/downloadManagingApp?identifier=setup',
      'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': {
        'com.google.android.apps.work.clouddpc.EXTRA_ENROLLMENT_TOKEN': token.value,
      },
    };

    return {
      name: token.name,
      value: token.value,
      expirationTimestamp: token.expirationTimestamp ?? '',
      qrPayload,
      enrollmentTokenUrl: token.qrCode ?? undefined,
    };
  }

  async listDevices(_tenantSlug: string): Promise<AmapiDevice[]> {
    const resp = await this.client.enterprises.devices.list({ parent: this.enterpriseName });
    return (resp.data.devices ?? []) as AmapiDevice[];
  }

  async getDevice(_tenantSlug: string, amapiName: string): Promise<AmapiDevice | null> {
    try {
      const resp = await this.client.enterprises.devices.get({ name: amapiName });
      return (resp.data ?? null) as AmapiDevice | null;
    } catch {
      return null;
    }
  }

  async issueCommand(req: {
    tenantSlug: string;
    deviceAmapiName: string;
    commandType: string;
    params: Record<string, unknown>;
  }): Promise<AmapiCommandResult> {
    const resp = await this.client.enterprises.devices.issueCommand({
      name: req.deviceAmapiName,
      requestBody: {
        type: req.commandType,
        ...(req.params as object),
      },
    });
    return {
      operationName: resp.data.name ?? '',
      payload: resp.data as Record<string, unknown>,
    };
  }

  async upsertPolicy(req: {
    tenantSlug: string;
    policyId: string;
    amapiPolicy: Record<string, unknown>;
  }): Promise<{ name: string; version: number }> {
    const name = `${this.enterpriseName}/policies/${req.policyId}`;
    const resp = await this.client.enterprises.policies.patch({
      name,
      requestBody: req.amapiPolicy as androidmanagement_v1.Schema$Policy,
    });
    return {
      name: resp.data.name ?? name,
      version: Number(resp.data.version ?? 1),
    };
  }
}
