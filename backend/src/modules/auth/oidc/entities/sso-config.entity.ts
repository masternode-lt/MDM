import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SsoMode = 'disabled' | 'enabled';

/**
 * Globali Entra ID SSO konfigūracija. Vienas aktyvus įrašas
 * (`mode='enabled'`) — užtikrinta partial unique indeksu.
 *
 * `clientSecretEncrypted` — AES-256-GCM šifrato eilutė (`v1:iv:tag:ct`),
 * žr. `EncryptionService`. Niekada negrąžinama klientui.
 */
@Entity({ schema: 'public', name: 'sso_configs' })
export class SsoConfig {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 16, default: 'disabled' })
  mode!: SsoMode;

  /** Entra ID directory (tenant) UUID — paimama iš Azure portal */
  @Column({ name: 'tenant_id', type: 'varchar', length: 128, nullable: true })
  tenantId!: string | null;

  @Column({ name: 'client_id', type: 'varchar', length: 128, nullable: true })
  clientId!: string | null;

  /** Šifruotas (AES-256-GCM) Client secret. NIEKADA negrąžinama API atsakymuose. */
  @Column({ name: 'client_secret_encrypted', type: 'text', nullable: true, select: false })
  clientSecretEncrypted!: string | null;

  @Column({ name: 'redirect_uri', type: 'varchar', length: 512, nullable: true })
  redirectUri!: string | null;

  /** Entra ID security group object IDs, leistini SSO login'ui */
  @Column({ name: 'allowed_groups', type: 'text', array: true, default: () => "ARRAY[]::TEXT[]" })
  allowedGroups!: string[];

  @Column({ name: 'jit_provisioning', type: 'boolean', default: true })
  jitProvisioning!: boolean;

  @Column({ name: 'default_role', type: 'varchar', length: 32, default: 'TENANT_VIEWER' })
  defaultRole!: 'TENANT_ADMIN' | 'TENANT_OPERATOR' | 'TENANT_VIEWER';

  /** JIT vartotojas pagal nutylėjimą prijungiamas prie šito tenant'o */
  @Column({ name: 'default_tenant_slug', type: 'varchar', length: 64, nullable: true })
  defaultTenantSlug!: string | null;

  /**
   * Override discovery URL — pravartu testams (mock IdP). Production'e
   * paliekama tuščia, tada konstruktuojama iš `tenantId`.
   */
  @Column({ name: 'issuer_url', type: 'varchar', length: 512, nullable: true })
  issuerUrl!: string | null;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy!: string | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
