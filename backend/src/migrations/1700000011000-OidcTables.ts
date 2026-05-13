import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Entra ID SSO (OIDC) lentelės.
 *
 * Saugomos `public` schemoje, nes:
 *  - Vienas globalus SSO konfigūracijos įrašas (SUPER_ADMIN administruoja)
 *  - Group→role mapping naudojamas cross-tenant (tenant_slug stulpelis nurodo
 *    į kurį tenant'ą JIT vartotojas turi būti įdėtas)
 *
 * Klientės secret saugomas `client_secret_encrypted` lauke per
 * `EncryptionService` (AES-256-GCM, v1 formatas).
 *
 * Audit log'as veiksmams su šitomis lentelėmis — per `AuditAction.SSO_CONFIG_*`
 * ir `SSO_GROUP_MAPPING_*` reikšmes (registruojama `platform_audit_log`).
 */
export class OidcTables1700000011000 implements MigrationInterface {
  name = 'OidcTables1700000011000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.sso_configs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        mode VARCHAR(16) NOT NULL DEFAULT 'disabled',
        tenant_id VARCHAR(128),
        client_id VARCHAR(128),
        client_secret_encrypted TEXT,
        redirect_uri VARCHAR(512),
        allowed_groups TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
        jit_provisioning BOOLEAN NOT NULL DEFAULT TRUE,
        default_role VARCHAR(32) NOT NULL DEFAULT 'TENANT_VIEWER',
        default_tenant_slug VARCHAR(64),
        issuer_url VARCHAR(512),
        updated_by UUID,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT sso_configs_mode_chk CHECK (mode IN ('disabled', 'enabled'))
      )
    `);

    // Tikimės tik vieno aktyvaus įrašo. Partial unique index ant 'enabled' būsenos.
    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sso_configs_singleton_enabled
      ON public.sso_configs ((mode))
      WHERE mode = 'enabled'
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.sso_group_mappings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        entra_group_id VARCHAR(64) NOT NULL,
        tenant_slug VARCHAR(64) NOT NULL,
        mdm_role VARCHAR(32) NOT NULL,
        description VARCHAR(256),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT sso_group_mappings_role_chk
          CHECK (mdm_role IN ('TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER'))
      )
    `);

    await qr.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sso_group_mappings_group_tenant
      ON public.sso_group_mappings(entra_group_id, tenant_slug)
    `);
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_sso_group_mappings_group
      ON public.sso_group_mappings(entra_group_id)
    `);
    await qr.query(`
      CREATE INDEX IF NOT EXISTS idx_sso_group_mappings_tenant
      ON public.sso_group_mappings(tenant_slug)
    `);

    // Pradinis 'disabled' įrašas — kad UI iškart turėtų ką rodyti
    await qr.query(`
      INSERT INTO public.sso_configs (mode, allowed_groups, jit_provisioning, default_role)
      SELECT 'disabled', ARRAY[]::TEXT[], TRUE, 'TENANT_VIEWER'
      WHERE NOT EXISTS (SELECT 1 FROM public.sso_configs)
    `);
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS public.sso_group_mappings CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS public.sso_configs CASCADE`);
  }
}
