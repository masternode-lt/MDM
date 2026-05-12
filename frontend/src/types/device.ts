export type DeviceStatus =
  | 'ACTIVE'
  | 'INACTIVE'
  | 'PROVISIONING'
  | 'LOST'
  | 'WIPED'
  | 'DISABLED';

export type ComplianceStatus = 'COMPLIANT' | 'NON_COMPLIANT' | 'UNKNOWN';

export type DeviceCommandType =
  | 'LOCK'
  | 'REBOOT'
  | 'WIPE'
  | 'RESET_PASSWORD'
  | 'RELINQUISH_OWNERSHIP'
  | 'CLEAR_APP_DATA'
  | 'START_LOST_MODE'
  | 'STOP_LOST_MODE';

export interface Device {
  id: string;
  name: string;
  manufacturer?: string;
  model?: string;
  imei?: string;
  serial?: string;
  osVersion?: string;
  securityPatchLevel?: string;
  battery?: number;
  totalStorage?: number;
  freeStorage?: number;
  wifiSsid?: string;
  ipAddress?: string;
  status: DeviceStatus;
  compliance: ComplianceStatus;
  policyId?: string;
  policyName?: string;
  policyApplyStatus?: 'APPLIED' | 'PENDING' | 'FAILED';
  lastSyncAt?: string;
  enrolledAt: string;
}

export interface DeviceCommandRequest {
  type: DeviceCommandType;
  reason: string;
  newPassword?: string;
  confirmUsername?: string;
}

export interface DeviceCommandResponse {
  id: string;
  deviceId: string;
  type: DeviceCommandType;
  status: 'QUEUED' | 'SENT' | 'ACK' | 'FAILED';
  createdAt: string;
}
