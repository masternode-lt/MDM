export type PolicyType = 'KIOSK' | 'FULLY_MANAGED' | 'WORK_PROFILE';

export type AppInstallType =
  | 'FORCE_INSTALLED'
  | 'AVAILABLE'
  | 'BLOCKED'
  | 'REQUIRED_FOR_SETUP'
  | 'KIOSK';

export type OsUpdateMode = 'AUTOMATIC' | 'POSTPONE' | 'WINDOWED';

export type PasswordQuality =
  | 'NUMERIC'
  | 'NUMERIC_COMPLEX'
  | 'ALPHABETIC'
  | 'ALPHANUMERIC'
  | 'COMPLEX';

export interface PolicyApp {
  packageName: string;
  installType: AppInstallType;
}

export interface PolicyRestrictions {
  camera: boolean;
  bluetooth: boolean;
  usbDebugging: boolean;
  screenCapture: boolean;
  factoryReset: boolean;
  installUnknownSources: boolean;
  safeBoot: boolean;
  addUser: boolean;
  microphone: boolean;
  location: boolean;
}

export interface PolicySecurity {
  minPinLength: number;
  biometricsAllowed: boolean;
  passwordQuality: PasswordQuality;
}

export interface PolicyNetwork {
  allowedWifiSsids: string[];
  vpnRequired: boolean;
  vpnPackage?: string;
}

export interface PolicyUpdates {
  mode: OsUpdateMode;
  windowStart?: string;
  windowEnd?: string;
}

export interface Policy {
  id: string;
  name: string;
  description?: string;
  type: PolicyType;
  kioskAppPackage?: string;
  apps: PolicyApp[];
  restrictions: PolicyRestrictions;
  security: PolicySecurity;
  network: PolicyNetwork;
  updates: PolicyUpdates;
  version: number;
  deviceCount: number;
  createdAt: string;
  updatedAt: string;
}

export type CreatePolicyRequest = Omit<
  Policy,
  'id' | 'version' | 'deviceCount' | 'createdAt' | 'updatedAt'
>;

export type UpdatePolicyRequest = Partial<CreatePolicyRequest>;

export interface CatalogApp {
  packageName: string;
  name: string;
  iconUrl?: string;
}
