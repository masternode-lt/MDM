export type Role = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';

export interface AuthUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: Role;
  mfaEnabled: boolean;
  mfaRequired: boolean;
  // Tenants this user can access (SUPER_ADMIN may have many; tenant users
  // have exactly one).
  tenants: TenantMembership[];
  // Tenant slug currently selected client-side.
  activeTenantSlug?: string;
  lastLoginAt?: string;
}

export interface TenantMembership {
  slug: string;
  name: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export type LoginResponse =
  | { status: 'OK'; accessToken: string; user: AuthUser }
  | { status: 'MFA_REQUIRED'; challengeId: string }
  | { status: 'MFA_SETUP_REQUIRED'; challengeId: string };

export interface MfaSetupResponse {
  // Base32 secret displayed if user cannot scan the QR.
  secret: string;
  // Pre-rendered QR PNG (base64, no data: prefix).
  qrPngBase64: string;
  otpauthUrl: string;
}

export interface MfaVerifyRequest {
  challengeId: string;
  code: string;
}

export interface MfaVerifyResponse {
  accessToken: string;
  user: AuthUser;
}
