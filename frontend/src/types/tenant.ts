export type TenantStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  contactEmail?: string;
  status: TenantStatus;
  userCount: number;
  deviceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenantRequest {
  slug: string;
  name: string;
  contactEmail?: string;
}

export interface UpdateTenantRequest {
  name?: string;
  contactEmail?: string;
  status?: TenantStatus;
}

export interface PlatformStats {
  totalTenants: number;
  activeTenants: number;
  totalDevices: number;
  totalUsers: number;
}
