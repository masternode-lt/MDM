import {
  AmapiDevice,
  AmapiEnrollmentToken,
  AmapiCommandResult,
} from './types';

export const AMAPI_SERVICE = Symbol('AMAPI_SERVICE');

/**
 * Vieningas AMAPI kontraktas — naudoja tiek `MockAmapiService`, tiek
 * `RealAmapiService` (ADR-002).
 */
export interface IAmapiService {
  /** Sukuria enrollment token'ą (su QR payload'u) tenant'ui */
  createEnrollmentToken(req: {
    tenantSlug: string;
    policyId: string | null;
    oneTime: boolean;
    ttlMinutes: number;
  }): Promise<AmapiEnrollmentToken>;

  /** Sąrašas tenant'o įrenginių AMAPI pusėje */
  listDevices(tenantSlug: string): Promise<AmapiDevice[]>;

  /** Įrenginio detalė pagal AMAPI name */
  getDevice(tenantSlug: string, amapiName: string): Promise<AmapiDevice | null>;

  /** Komanda įrenginiui (LOCK, REBOOT, WIPE, ...) */
  issueCommand(req: {
    tenantSlug: string;
    deviceAmapiName: string;
    commandType: string;
    params: Record<string, unknown>;
  }): Promise<AmapiCommandResult>;

  /** Įkelti politiką į AMAPI (PATCH enterprises/{eid}/policies/{pid}) */
  upsertPolicy(req: {
    tenantSlug: string;
    policyId: string;
    amapiPolicy: Record<string, unknown>;
  }): Promise<{ name: string; version: number }>;
}
