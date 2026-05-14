import { apiClient } from './client';
import type {
  ComplianceStatus,
  Device,
  DeviceCommandRequest,
  DeviceCommandResponse,
  DeviceStatus,
} from '@/types/device';

// Backend grąžina `enrollmentState` + `complianceState`; UI naudoja `status` + `compliance`.
type ApiDevice = {
  id: string;
  imei?: string | null;
  serialNumber?: string | null;
  model?: string | null;
  manufacturer?: string | null;
  osVersion?: string | null;
  securityPatchLevel?: string | null;
  enrollmentState?: string | null;
  complianceState?: string | null;
  policyId?: string | null;
  lastSyncAt?: string | null;
  batteryLevel?: number | null;
  storageFreeGb?: number | null;
  amapiName?: string | null;
  tags?: string[];
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
};

const ENROLL_TO_UI: Record<string, DeviceStatus> = {
  PENDING: 'PROVISIONING',
  ACTIVE: 'ACTIVE',
  PROVISIONING: 'PROVISIONING',
  DISABLED: 'DISABLED',
  DELETED: 'WIPED',
  LOST: 'LOST',
  WIPED: 'WIPED',
  INACTIVE: 'INACTIVE',
};

const COMPLIANCE_TO_UI: Record<string, ComplianceStatus> = {
  COMPLIANT: 'COMPLIANT',
  NON_COMPLIANT: 'NON_COMPLIANT',
  UNKNOWN: 'UNKNOWN',
};

function fromApi(d: ApiDevice): Device {
  const enroll = (d.enrollmentState ?? 'PENDING').toUpperCase();
  const comp = (d.complianceState ?? 'UNKNOWN').toUpperCase();
  return {
    id: d.id,
    name: d.model || d.imei || d.serialNumber || d.id.slice(0, 8),
    manufacturer: d.manufacturer ?? undefined,
    model: d.model ?? undefined,
    imei: d.imei ?? undefined,
    serial: d.serialNumber ?? undefined,
    osVersion: d.osVersion ?? undefined,
    securityPatchLevel: d.securityPatchLevel ?? undefined,
    battery: d.batteryLevel ?? undefined,
    freeStorage: d.storageFreeGb ?? undefined,
    status: ENROLL_TO_UI[enroll] ?? 'INACTIVE',
    compliance: COMPLIANCE_TO_UI[comp] ?? 'UNKNOWN',
    policyId: d.policyId ?? undefined,
    lastSyncAt: d.lastSyncAt ?? undefined,
    enrolledAt: d.createdAt,
  };
}

export async function listDevices(tenantSlug: string): Promise<Device[]> {
  const { data } = await apiClient.get<ApiDevice[]>(`/tenants/${tenantSlug}/devices`);
  return data.map(fromApi);
}

export async function getDevice(tenantSlug: string, id: string): Promise<Device> {
  const { data } = await apiClient.get<ApiDevice>(`/tenants/${tenantSlug}/devices/${id}`);
  return fromApi(data);
}

export async function updateDevice(
  tenantSlug: string,
  id: string,
  body: Partial<Pick<Device, 'name' | 'policyId'>>,
): Promise<Device> {
  // UI siunčia 'name', kuris backend'e neturi atitinkančio lauko — siunčiam tik policyId
  const payload: Record<string, unknown> = {};
  if (body.policyId !== undefined) payload.policyId = body.policyId;
  const { data } = await apiClient.put<ApiDevice>(`/tenants/${tenantSlug}/devices/${id}`, payload);
  return fromApi(data);
}

export async function deleteDevice(tenantSlug: string, id: string): Promise<void> {
  await apiClient.delete(`/tenants/${tenantSlug}/devices/${id}`);
}

export async function issueCommand(
  tenantSlug: string,
  id: string,
  body: DeviceCommandRequest,
): Promise<DeviceCommandResponse> {
  const { data } = await apiClient.post<DeviceCommandResponse>(
    `/tenants/${tenantSlug}/devices/${id}/commands`,
    body,
  );
  return data;
}
