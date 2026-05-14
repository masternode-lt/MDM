import { apiClient } from './client';
import type {
  CreateTenantRequest,
  PlatformStats,
  Tenant,
  TenantStatus,
  UpdateTenantRequest,
} from '@/types/tenant';

// Backend grąžina `isActive: boolean` + optional `status/userCount/deviceCount`;
// UI naudoja `status: 'ACTIVE'|'INACTIVE'|'SUSPENDED'` + count'us. Mapping API kliento sluoksnyje.
type ApiTenant = {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
  status?: TenantStatus;
  userCount?: number;
  deviceCount?: number;
  createdAt: string;
  updatedAt: string;
};

function fromApi(t: ApiTenant): Tenant {
  return {
    id: t.id,
    slug: t.slug,
    name: t.name,
    contactEmail: undefined,
    status: t.status ?? (t.isActive === false ? 'INACTIVE' : 'ACTIVE'),
    userCount: t.userCount ?? 0,
    deviceCount: t.deviceCount ?? 0,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

export async function listTenants(): Promise<Tenant[]> {
  const { data } = await apiClient.get<ApiTenant[]>('/platform/tenants');
  return data.map(fromApi);
}

export async function getTenant(slug: string): Promise<Tenant> {
  const { data } = await apiClient.get<ApiTenant>(`/platform/tenants/${slug}`);
  return fromApi(data);
}

export async function createTenant(body: CreateTenantRequest): Promise<Tenant> {
  const { data } = await apiClient.post<ApiTenant>('/platform/tenants', body);
  return fromApi(data);
}

export async function updateTenant(slug: string, body: UpdateTenantRequest): Promise<Tenant> {
  const payload: Record<string, unknown> = {};
  if (body.name !== undefined) payload.name = body.name;
  if (body.status !== undefined) payload.isActive = body.status === 'ACTIVE';
  const { data } = await apiClient.put<ApiTenant>(`/platform/tenants/${slug}`, payload);
  return fromApi(data);
}

export async function deleteTenant(slug: string): Promise<void> {
  await apiClient.delete(`/platform/tenants/${slug}`);
}

export async function platformStats(): Promise<PlatformStats> {
  const { data } = await apiClient.get<PlatformStats>('/platform/stats');
  return data;
}
