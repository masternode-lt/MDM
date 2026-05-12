import type { Role } from '@/types/auth';

export interface PermissionMap {
  // Platform-level (SUPER_ADMIN only)
  canManageTenants: boolean;
  canViewPlatformDashboard: boolean;

  // Tenant-level write operations
  canManageUsers: boolean;
  canManageDevices: boolean;
  canManagePolicies: boolean;
  canManageApps: boolean;
  canManageEnrollment: boolean;

  // Destructive device commands
  canIssueLockCommand: boolean;
  canIssueRebootCommand: boolean;
  canIssueWipeCommand: boolean;
  canIssueResetPasswordCommand: boolean;

  // Audit
  canViewAudit: boolean;
  canExportAudit: boolean;

  // Profile / self
  canChangeOwnPassword: boolean;
  canManageOwnMfa: boolean;
}

const EMPTY: PermissionMap = {
  canManageTenants: false,
  canViewPlatformDashboard: false,
  canManageUsers: false,
  canManageDevices: false,
  canManagePolicies: false,
  canManageApps: false,
  canManageEnrollment: false,
  canIssueLockCommand: false,
  canIssueRebootCommand: false,
  canIssueWipeCommand: false,
  canIssueResetPasswordCommand: false,
  canViewAudit: false,
  canExportAudit: false,
  canChangeOwnPassword: true,
  canManageOwnMfa: true,
};

export function buildPermissions(role: Role | undefined | null): PermissionMap {
  if (!role) return EMPTY;
  switch (role) {
    case 'SUPER_ADMIN':
      return {
        ...EMPTY,
        canManageTenants: true,
        canViewPlatformDashboard: true,
        canViewAudit: true,
        canExportAudit: true,
      };
    case 'TENANT_ADMIN':
      return {
        ...EMPTY,
        canManageUsers: true,
        canManageDevices: true,
        canManagePolicies: true,
        canManageApps: true,
        canManageEnrollment: true,
        canIssueLockCommand: true,
        canIssueRebootCommand: true,
        canIssueWipeCommand: true,
        canIssueResetPasswordCommand: true,
        canViewAudit: true,
        canExportAudit: true,
      };
    case 'TENANT_OPERATOR':
      return {
        ...EMPTY,
        canManageDevices: true,
        canManageEnrollment: true,
        canIssueLockCommand: true,
        canIssueRebootCommand: true,
        canIssueResetPasswordCommand: true,
        canViewAudit: true,
      };
    case 'TENANT_VIEWER':
      return {
        ...EMPTY,
        canViewAudit: true,
      };
    default:
      return EMPTY;
  }
}
