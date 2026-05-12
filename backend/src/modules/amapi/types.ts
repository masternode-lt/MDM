/**
 * AMAPI tipų aprašymas. Sutampa su Google AMAPI REST atsako struktūromis,
 * tačiau supaprastinta — laikom tik tai, ko reikia mūsų sluoksniui.
 */

export interface AmapiEnrollmentToken {
  /** Pilnas Google API `name` formatas: `enterprises/{eid}/enrollmentTokens/{id}` */
  name: string;
  /** Tikrasis token string'as įdedamas į QR */
  value: string;
  /** ISO timestamp */
  expirationTimestamp: string;
  /** Google AMAPI QR payload pagal Android provisioning spec'ą */
  qrPayload: AmapiQrPayload;
  /** URL'as, kuris atlieka enrollment'ą (atskirai nuo QR — backup variantas) */
  enrollmentTokenUrl?: string;
}

export interface AmapiQrPayload {
  'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME': string;
  'android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM': string;
  'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION': string;
  'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE': {
    'com.google.android.apps.work.clouddpc.EXTRA_ENROLLMENT_TOKEN': string;
  };
}

export interface AmapiDevice {
  name: string;
  state: 'ACTIVE' | 'DISABLED' | 'DELETED' | 'PROVISIONING';
  policyName?: string;
  enrollmentTime?: string;
  lastStatusReportTime?: string;
  hardwareInfo?: {
    brand?: string;
    hardware?: string;
    serialNumber?: string;
    deviceBasebandVersion?: string;
    model?: string;
    manufacturer?: string;
  };
  softwareInfo?: {
    androidVersion?: string;
    securityPatchLevel?: string;
  };
  appliedPolicyName?: string;
}

export interface AmapiCommandResult {
  operationName: string;
  payload: Record<string, unknown>;
}
