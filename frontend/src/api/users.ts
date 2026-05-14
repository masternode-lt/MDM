import { apiClient } from './client';
import type { CreateUserRequest, TenantUser, UpdateUserRequest } from '@/types/user';

// Backend laiko vieną `fullName`; UI dirba su atskirais firstName/lastName.
// Mapping daromas API kliento sluoksnyje — UI nekomplikuojamas.
type ApiUser = Omit<TenantUser, 'firstName' | 'lastName' | 'active' | 'mfaEnabled' | 'mfaEnforced'> & {
  fullName: string;
  isActive: boolean;
  mfaPendingActivation?: boolean;
  mfaSecret?: string | null;
};

function splitName(full?: string): { firstName?: string; lastName?: string } {
  if (!full) return {};
  const parts = full.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function fromApi(u: ApiUser): TenantUser {
  const { firstName, lastName } = splitName(u.fullName);
  return {
    id: u.id,
    email: u.email,
    firstName,
    lastName,
    role: u.role,
    active: u.isActive,
    mfaEnabled: !!u.mfaSecret && !u.mfaPendingActivation,
    mfaEnforced: !u.mfaPendingActivation,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

function joinName(first?: string, last?: string, email?: string): string {
  const joined = [first, last].filter(Boolean).join(' ').trim();
  return joined || email || 'Vartotojas';
}

export async function listUsers(tenantSlug: string): Promise<TenantUser[]> {
  const { data } = await apiClient.get<ApiUser[]>(`/tenants/${tenantSlug}/users`);
  return data.map(fromApi);
}

export async function getUser(tenantSlug: string, id: string): Promise<TenantUser> {
  const { data } = await apiClient.get<ApiUser>(`/tenants/${tenantSlug}/users/${id}`);
  return fromApi(data);
}

export async function createUser(
  tenantSlug: string,
  body: CreateUserRequest,
): Promise<TenantUser> {
  const payload = {
    email: body.email,
    fullName: joinName(body.firstName, body.lastName, body.email),
    role: body.role,
    password: body.tempPassword,
  };
  const { data } = await apiClient.post<ApiUser>(`/tenants/${tenantSlug}/users`, payload);
  return fromApi(data);
}

export async function updateUser(
  tenantSlug: string,
  id: string,
  body: UpdateUserRequest,
): Promise<TenantUser> {
  const payload: Record<string, unknown> = {};
  if (body.firstName !== undefined || body.lastName !== undefined) {
    payload.fullName = joinName(body.firstName, body.lastName);
  }
  if (body.role !== undefined) payload.role = body.role;
  if (body.active !== undefined) payload.isActive = body.active;
  const { data } = await apiClient.put<ApiUser>(`/tenants/${tenantSlug}/users/${id}`, payload);
  return fromApi(data);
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
