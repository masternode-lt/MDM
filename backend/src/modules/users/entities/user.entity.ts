import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Tenant } from '../../tenants/entities/tenant.entity';

export type TenantRole = 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';

/**
 * Tenant-scoped vartotojas. Saugomas `public` schemos lentelėje
 * `platform_users_in_tenant` (su `tenant_id` foreign key'um) — tenant'o
 * priklausymą valdom per ryšį, ne per schema migration (paprastesnis
 * cross-tenant lookup'as login flow'e).
 */
@Entity({ schema: 'public', name: 'platform_users_in_tenant' })
@Index(['email'], { unique: true })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  tenantId!: string;

  @ManyToOne(() => Tenant, { onDelete: 'CASCADE', eager: false })
  @JoinColumn({ name: 'tenant_id' })
  tenant?: Tenant;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 128 })
  fullName!: string;

  @Column({ type: 'varchar', length: 64 })
  role!: TenantRole;

  @Column({ type: 'varchar', length: 256, select: false })
  passwordHash!: string;

  @Column({ type: 'simple-array', default: '', select: false })
  passwordHistory!: string[];

  @Column({ type: 'timestamptz', nullable: true })
  passwordChangedAt!: Date | null;

  /** Šifruotas (AES-256-GCM) TOTP secret'as. NULL — MFA neaktyvuota. */
  @Column({ type: 'text', nullable: true, select: false })
  mfaSecret!: string | null;

  @Column({ type: 'boolean', default: false })
  mfaPendingActivation!: boolean;

  @Column({ type: 'integer', default: 0 })
  failedLoginCount!: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
