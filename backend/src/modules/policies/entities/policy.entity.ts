import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'policies' })
export class Policy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ name: 'kiosk_mode', type: 'boolean', default: false })
  kioskMode!: boolean;

  @Column({ name: 'kiosk_app', type: 'varchar', length: 128, nullable: true })
  kioskApp!: string | null;

  @Column({ name: 'allowed_apps', type: 'jsonb', default: () => "'[]'::jsonb" })
  allowedApps!: Array<{
    packageName: string;
    installType: 'AVAILABLE' | 'FORCE_INSTALLED' | 'PREINSTALLED' | 'BLOCKED' | 'REQUIRED_FOR_SETUP';
    defaultPermissionPolicy?: 'GRANT' | 'DENY' | 'PROMPT';
  }>;

  @Column({ name: 'blocked_features', type: 'jsonb', default: () => "'{}'::jsonb" })
  blockedFeatures!: {
    cameraDisabled?: boolean;
    microphoneAccess?: 'MICROPHONE_ACCESS_DISABLED' | 'MICROPHONE_ACCESS_USER_CHOICE';
    bluetoothDisabled?: boolean;
    usbDataAccessDisabled?: boolean;
    factoryResetDisabled?: boolean;
    safeBootDisabled?: boolean;
    screenCaptureDisabled?: boolean;
    installUnknownSourcesAllowed?: boolean;
    addUserDisabled?: boolean;
    locationMode?: 'HIGH_ACCURACY' | 'SENSORS_ONLY' | 'BATTERY_SAVING' | 'OFF';
  };

  @Column({ name: 'password_policy', type: 'jsonb', default: () => "'{}'::jsonb" })
  passwordPolicy!: {
    minLength?: number;
    quality?: 'NUMERIC' | 'NUMERIC_COMPLEX' | 'ALPHABETIC' | 'ALPHANUMERIC' | 'COMPLEX' | 'BIOMETRIC_WEAK';
    requireBiometric?: boolean;
  };

  @Column({ name: 'update_policy', type: 'jsonb', default: () => "'{}'::jsonb" })
  updatePolicy!: {
    type?: 'AUTOMATIC' | 'POSTPONE' | 'WINDOWED';
    startMinutes?: number;
    endMinutes?: number;
  };

  @Column({ name: 'network_policy', type: 'jsonb', default: () => "'{}'::jsonb" })
  networkPolicy!: {
    allowedWifiSsids?: string[];
    blockMobileData?: boolean;
    vpnAlwaysOn?: string | null;
  };

  @Column({ name: 'raw_amapi_json', type: 'jsonb', nullable: true })
  rawAmapiJson!: Record<string, unknown> | null;

  @Column({ type: 'integer', default: 1 })
  version!: number;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault!: boolean;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
