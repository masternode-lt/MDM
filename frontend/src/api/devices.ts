import { apiClient } from './client';
import type {
  Device,
  DeviceCommandRequest,
  DeviceCommandResponse,
} from '@/types/device';

export async function listDevices(tenantSlug: string): Promise<Device[]> {
  const { data } = await apiClient.get<Device[]>(`/tenants/${tenantSlug}/devices`);
  return data;
}

export async function getDevice(tenantSlug: string, id: string): Promise<Device> {
  const { data } = await apiClient.get<Device>(`/tenants/${tenantSlug}/devices/${id}`);
  return data;
}

export async function updateDevice(
  tenantSlug: string,
  id: string,
  body: Partial<Pick<Device, 'name' | 'policyId'>>,
): Promise<Device> {
  const { data } = await apiClient.put<Device>(`/tenants/${tenantSlug}/devices/${id}`, body);
  return data;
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
