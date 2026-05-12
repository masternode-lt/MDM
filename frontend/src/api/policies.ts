import { apiClient } from './client';
import type {
  CatalogApp,
  CreatePolicyRequest,
  Policy,
  UpdatePolicyRequest,
} from '@/types/policy';

export async function listPolicies(tenantSlug: string): Promise<Policy[]> {
  const { data } = await apiClient.get<Policy[]>(`/tenants/${tenantSlug}/policies`);
  return data;
}

export async function getPolicy(tenantSlug: string, id: string): Promise<Policy> {
  const { data } = await apiClient.get<Policy>(`/tenants/${tenantSlug}/policies/${id}`);
  return data;
}

export async function createPolicy(
  tenantSlug: string,
  body: CreatePolicyRequest,
): Promise<Policy> {
  const { data } = await apiClient.post<Policy>(`/tenants/${tenantSlug}/policies`, body);
  return data;
}

export async function updatePolicy(
  tenantSlug: string,
  id: string,
  body: UpdatePolicyRequest,
): Promise<Policy> {
  const { data } = await apiClient.put<Policy>(`/tenants/${tenantSlug}/policies/${id}`, body);
  return data;
}

export async function deletePolicy(tenantSlug: string, id: string): Promise<void> {
  await apiClient.delete(`/tenants/${tenantSlug}/policies/${id}`);
}

// Managed Google Play catalog. In mock mode the backend returns a static list
// of common system apps. In production it queries the tenant's Google Play
// approved-apps list.
export async function listCatalogApps(tenantSlug: string): Promise<CatalogApp[]> {
  const { data } = await apiClient.get<CatalogApp[]>(`/tenants/${tenantSlug}/apps`);
  return data;
}

export async function addCatalogApp(
  tenantSlug: string,
  body: { packageName: string; name: string },
): Promise<CatalogApp> {
  const { data } = await apiClient.post<CatalogApp>(`/tenants/${tenantSlug}/apps`, body);
  return data;
}

export async function removeCatalogApp(tenantSlug: string, packageName: string): Promise<void> {
  await apiClient.delete(`/tenants/${tenantSlug}/apps/${encodeURIComponent(packageName)}`);
}
