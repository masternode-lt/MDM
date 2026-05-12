import { apiClient } from './client';
import type { CreateUserRequest, TenantUser, UpdateUserRequest } from '@/types/user';

export async function listUsers(tenantSlug: string): Promise<TenantUser[]> {
  const { data } = await apiClient.get<TenantUser[]>(`/tenants/${tenantSlug}/users`);
  return data;
}

export async function getUser(tenantSlug: string, id: string): Promise<TenantUser> {
  const { data } = await apiClient.get<TenantUser>(`/tenants/${tenantSlug}/users/${id}`);
  return data;
}

export async function createUser(
  tenantSlug: string,
  body: CreateUserRequest,
): Promise<TenantUser> {
  const { data } = await apiClient.post<TenantUser>(`/tenants/${tenantSlug}/users`, body);
  return data;
}

export async function updateUser(
  tenantSlug: string,
  id: string,
  body: UpdateUserRequest,
): Promise<TenantUser> {
  const { data } = await apiClient.put<TenantUser>(`/tenants/${tenantSlug}/users/${id}`, body);
  return data;
}

export async function deleteUser(tenantSlug: string, id: string): Promise<void> {
  await apiClient.delete(`/tenants/${tenantSlug}/users/${id}`);
}

export async function resetUserPassword(
  tenantSlug: string,
  id: string,
): Promise<{ tempPassword: string }> {
  const { data } = await apiClient.post<{ tempPassword: string }>(
    `/tenants/${tenantSlug}/users/${id}/reset-password`,
  );
  return data;
}

export async function disableUserMfa(tenantSlug: string, id: string): Promise<void> {
  await apiClient.post(`/tenants/${tenantSlug}/users/${id}/disable-mfa`);
}
