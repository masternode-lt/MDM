import type { Role } from './auth';

export interface TenantUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: Role;
  active: boolean;
  mfaEnabled: boolean;
  mfaEnforced: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface CreateUserRequest {
  email: string;
  firstName?: string;
  lastName?: string;
  role: Role;
  tempPassword: string;
  mfaEnforced?: boolean;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  role?: Role;
  active?: boolean;
  mfaEnforced?: boolean;
}
