import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type EnrollmentState =
  | 'PENDING'
  | 'PROVISIONING'
  | 'ACTIVE'
  | 'DISABLED'
  | 'DELETED';

export type ComplianceState =
  | 'UNKNOWN'
  | 'COMPLIANT'
  | 'NON_COMPLIANT';

/**
 * Įrenginio entitetas. Saugomas tenant'o schemoje.
 * Lentelės pavadinimas — `devices` (schemoje tenant_*).
 */
@Entity({ name: 'devices' })
@Index(['imei'])
@Index(['serialNumber'])
export class Device {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_slug', type: 'varchar', length: 64 })
  tenantSlug!: string;

  @Column({ name: 'amapi_name', type: 'varchar', length: 256, nullable: true })
  amapiName!: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  imei!: string | null;

  @Column({ name: 'serial_number', type: 'varchar', length: 64, nullable: true })
  serialNumber!: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  model!: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  manufacturer!: string | null;

  @Column({ name: 'os_version', type: 'varchar', length: 32, nullable: true })
  osVersion!: string | null;

  @Column({ name: 'security_patch_level', type: 'varchar', length: 16, nullable: true })
  securityPatchLevel!: string | null;

  @Column({ name: 'enrollment_state', type: 'varchar', length: 32, default: 'PENDING' })
  enrollmentState!: EnrollmentState;

  @Column({ name: 'policy_id', type: 'uuid', nullable: true })
  policyId!: string | null;

  @Column({ name: 'last_sync_at', type: 'timestamptz', nullable: true })
  lastSyncAt!: Date | null;

  @Column({ name: 'battery_level', type: 'integer', nullable: true })
  batteryLevel!: number | null;

  @Column({ name: 'storage_free_gb', type: 'numeric', precision: 8, scale: 2, nullable: true })
  storageFreeGb!: number | null;

  @Column({ name: 'compliance_state', type: 'varchar', length: 32, default: 'UNKNOWN' })
  complianceState!: ComplianceState;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags!: string[];

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
