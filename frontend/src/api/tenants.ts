import { apiClient } from './client';
import type {
  CreateTenantRequest,
  PlatformStats,
  Tenant,
  UpdateTenantRequest,
} from '@/types/tenant';

export async function listTenants(): Promise<Tenant[]> {
  const { data } = await apiClient.get<Tenant[]>('/platform/tenants');
  return data;
}

export async function getTenant(slug: string): Promise<Tenant> {
  const { data } = await apiClient.get<Tenant>(`/platform/tenants/${slug}`);
  return data;
}

export async function createTenant(body: CreateTenantRequest): Promise<Tenant> {
  const { data } = await apiClient.post<Tenant>('/platform/tenants', body);
  return data;
}

export async function updateTenant(slug: string, body: UpdateTenantRequest): Promise<Tenant> {
  const { data } = await apiClient.put<Tenant>(`/platform/tenants/${slug}`, body);
  return data;
}

export async function deleteTenant(slug: string): Promise<void> {
  await apiClient.delete(`/platform/tenants/${slug}`);
}

export async function platformStats(): Promise<PlatformStats> {
  const { data } = await apiClient.get<PlatformStats>('/platform/stats');
  return data;
}
