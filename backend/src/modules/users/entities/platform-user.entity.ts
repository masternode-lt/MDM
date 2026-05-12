import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Platformos lygmens vartotojas — SUPER_ADMIN.
 * Izoliuotas nuo tenant duomenų (ADR-012).
 */
@Entity({ schema: 'public', name: 'platform_users' })
@Index(['email'], { unique: true })
export class PlatformUser {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 128 })
  fullName!: string;

  // Visada SUPER_ADMIN — laikom kaip stulpelį palaikomumui, jei
  // ateityje atsirastų platformos role'ių daugiau (audit-viewer t.t.)
  @Column({ type: 'varchar', length: 32, default: 'SUPER_ADMIN' })
  role!: 'SUPER_ADMIN';

  @Column({ type: 'varchar', length: 256, select: false })
  passwordHash!: string;

  @Column({ type: 'simple-array', default: '', select: false })
  passwordHistory!: string[];

  @Column({ type: 'timestamptz', nullable: true })
  passwordChangedAt!: Date | null;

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
