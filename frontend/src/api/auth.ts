import { apiClient } from './client';
import type {
  AuthUser,
  LoginRequest,
  LoginResponse,
  MfaSetupResponse,
  MfaVerifyRequest,
  MfaVerifyResponse,
} from '@/types/auth';

export async function login(body: LoginRequest): Promise<LoginResponse> {
  const { data } = await apiClient.post<LoginResponse>('/auth/login', body);
  return data;
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function refresh(): Promise<{ accessToken: string }> {
  const { data } = await apiClient.post<{ accessToken: string }>('/auth/refresh');
  return data;
}

export async function setupMfa(challengeId: string): Promise<MfaSetupResponse> {
  const { data } = await apiClient.post<MfaSetupResponse>('/auth/mfa/setup', { challengeId });
  return data;
}

export async function verifyMfa(body: MfaVerifyRequest): Promise<MfaVerifyResponse> {
  const { data } = await apiClient.post<MfaVerifyResponse>('/auth/mfa/verify', body);
  return data;
}

export async function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await apiClient.post('/auth/password', body);
}

export async function me(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>('/auth/me');
  return data;
}
