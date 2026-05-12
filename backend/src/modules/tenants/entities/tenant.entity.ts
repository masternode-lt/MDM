import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ schema: 'public', name: 'platform_tenants' })
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  slug!: string;

  @Column({ type: 'varchar', length: 128 })
  name!: string;

  @Column({ type: 'varchar', length: 256, nullable: true })
  description!: string | null;

  /**
   * PostgreSQL schemos pavadinimas šio tenant'o duomenims.
   * Sukuriamas iš slug'o, žr. TenantContextService.schemaFromSlug.
   */
  @Column({ name: 'schema_name', type: 'varchar', length: 80 })
  schemaName!: string;

  @Column({ name: 'schema_version', type: 'integer', default: 1 })
  schemaVersion!: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  /**
   * Kiek dienų saugomi audito įrašai (PROMPT.md 2.5: 550 d. default).
   */
  @Column({ name: 'audit_retention_days', type: 'integer', default: 550 })
  auditRetentionDays!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
