import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { TenantRole } from '../../../users/entities/user.entity';

/**
 * Entra ID security group → MDM rolė + tenant mapping'as.
 *
 * Vienas (group, tenant) porelis turi būti unikalus — tas pats Entra ID
 * group'as gali sutekti į skirtingus tenant'us su skirtingomis rolėmis
 * (multi-tenant scenarijus, kai pvz. tas pats LKT auditorius mato kelis
 * tenant'us). Užtikrinta unique indeksu migracijoje.
 */
@Entity({ schema: 'public', name: 'sso_group_mappings' })
@Index(['entraGroupId', 'tenantSlug'], { unique: true })
export class SsoGroupMapping {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Entra ID group object ID (GUID) — pvz. `1a2b3c4d-...` */
  @Column({ name: 'entra_group_id', type: 'varchar', length: 64 })
  @Index()
  entraGroupId!: string;

  /** MDM tenant slug'as — į kurį tenant'ą prijungti vartotoją */
  @Column({ name: 'tenant_slug', type: 'varchar', length: 64 })
  @Index()
  tenantSlug!: string;

  /** Priskiriama MDM rolė. SUPER_ADMIN NĖRA leidžiama (break-glass tik lokalus). */
  @Column({ name: 'mdm_role', type: 'varchar', length: 32 })
  mdmRole!: TenantRole;

  @Column({ type: 'varchar', length: 256, nullable: true })
  description!: string | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
