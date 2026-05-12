export type AuditAction =
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'MFA_ENABLED'
  | 'MFA_DISABLED'
  | 'MFA_VERIFIED'
  | 'PASSWORD_CHANGED'
  | 'PASSWORD_RESET'
  | 'TENANT_CREATED'
  | 'TENANT_UPDATED'
  | 'TENANT_DELETED'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'USER_DELETED'
  | 'ROLE_CHANGED'
  | 'POLICY_CREATED'
  | 'POLICY_UPDATED'
  | 'POLICY_DELETED'
  | 'DEVICE_ENROLLED'
  | 'DEVICE_COMMAND_LOCK'
  | 'DEVICE_COMMAND_REBOOT'
  | 'DEVICE_COMMAND_WIPE'
  | 'DEVICE_COMMAND_RESET_PASSWORD'
  | 'DEVICE_UNENROLLED'
  | 'APP_CATALOG_ADDED'
  | 'APP_CATALOG_REMOVED'
  | 'AUDIT_EXPORTED'
  | 'ACCOUNT_LOCKOUT'
  | 'ENROLLMENT_TOKEN_CREATED'
  | 'SETTINGS_CHANGED';

export const ALL_AUDIT_ACTIONS: AuditAction[] = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'LOGOUT',
  'MFA_ENABLED',
  'MFA_DISABLED',
  'MFA_VERIFIED',
  'PASSWORD_CHANGED',
  'PASSWORD_RESET',
  'TENANT_CREATED',
  'TENANT_UPDATED',
  'TENANT_DELETED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_DELETED',
  'ROLE_CHANGED',
  'POLICY_CREATED',
  'POLICY_UPDATED',
  'POLICY_DELETED',
  'DEVICE_ENROLLED',
  'DEVICE_COMMAND_LOCK',
  'DEVICE_COMMAND_REBOOT',
  'DEVICE_COMMAND_WIPE',
  'DEVICE_COMMAND_RESET_PASSWORD',
  'DEVICE_UNENROLLED',
  'APP_CATALOG_ADDED',
  'APP_CATALOG_REMOVED',
  'AUDIT_EXPORTED',
  'ACCOUNT_LOCKOUT',
  'ENROLLMENT_TOKEN_CREATED',
  'SETTINGS_CHANGED',
];

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorUserId?: string;
  actorEmail?: string;
  action: AuditAction;
  resourceType?: string;
  resourceId?: string;
  beforeJson?: unknown;
  afterJson?: unknown;
  ip?: string;
  userAgent?: string;
  success: boolean;
  errorMessage?: string;
}

export interface AuditFilters {
  from?: string;
  to?: string;
  actor?: string;
  actions?: AuditAction[];
  resourceType?: string;
  success?: boolean;
  page?: number;
  pageSize?: number;
}

export interface AuditExportRequest {
  format: 'CSV' | 'JSON';
  filters?: AuditFilters;
  includeManifest?: boolean;
}
