import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Per-tenant SIEM konfigūracija. Sutalpina ir Sentinel, ir FortiSIEM
 * nustatymus vienoje lentelėje (`adapter_name` skiria).
 *
 * Saugoma tenant'o schemoje (`tenant_<slug>.siem_configs`), kad MULTI-TENANT
 * izoliacija būtų pilna (ADR-001).
 *
 * `config` JSONB laukas — visas adapter'io DTO užšifruotas per
 * `EncryptionService.encrypt()` (AES-256-GCM, ADR-003), nes jame yra
 * `clientSecret` / kiti slapti laukai.
 */
@Entity({ name: 'siem_configs' })
@Index(['adapterName'])
export class SiemConfig {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'adapter_name', type: 'varchar', length: 32 })
  adapterName!: 'sentinel' | 'fortisiem';

  /**
   * Šifruotas JSON'as. Saugomas kaip TEXT (ne JSONB), nes po šifravimo
   * tai jau ne JSON'as, o `v1:iv:tag:ciphertext` formatas.
   */
  @Column({ type: 'text' })
  config!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ name: 'last_test_at', type: 'timestamptz', nullable: true })
  lastTestAt!: Date | null;

  @Column({ name: 'last_test_success', type: 'boolean', nullable: true })
  lastTestSuccess!: boolean | null;

  @Column({ name: 'last_test_message', type: 'text', nullable: true })
  lastTestMessage!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
