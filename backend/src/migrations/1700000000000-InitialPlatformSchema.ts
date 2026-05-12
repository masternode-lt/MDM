import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pradinė `public` schemos struktūra:
 *  - platform_tenants (tenant metaduomenys)
 *  - platform_users (SUPER_ADMIN'ai)
 *  - platform_users_in_tenant (tenant-scoped vartotojai)
 *  - platform_refresh_tokens (visų rolių refresh tokenai)
 *  - platform_audit_log (platformos lygmens auditas — be tenant'o)
 *  - platform_migrations — sukuriama automatiškai TypeORM CLI
 */
export class InitialPlatformSchema1700000000000 implements MigrationInterface {
  name = 'InitialPlatformSchema1700000000000';

  public async up(qr: QueryRunner): Promise<void> {
    await qr.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.platform_tenants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug VARCHAR(64) UNIQUE NOT NULL,
        name VARCHAR(128) NOT NULL,
        description VARCHAR(256),
        schema_name VARCHAR(80) NOT NULL,
        schema_version INTEGER NOT NULL DEFAULT 1,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        audit_retention_days INTEGER NOT NULL DEFAULT 550,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.platform_users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email VARCHAR(254) UNIQUE NOT NULL,
        full_name VARCHAR(128) NOT NULL,
        role VARCHAR(32) NOT NULL DEFAULT 'SUPER_ADMIN',
        password_hash VARCHAR(256) NOT NULL,
        password_history TEXT NOT NULL DEFAULT '',
        password_changed_at TIMESTAMPTZ,
        mfa_secret TEXT,
        mfa_pending_activation BOOLEAN NOT NULL DEFAULT FALSE,
        failed_login_count INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        last_login_at TIMESTAMPTZ,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.platform_users_in_tenant (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL REFERENCES public.platform_tenants(id) ON DELETE CASCADE,
        email VARCHAR(254) UNIQUE NOT NULL,
        full_name VARCHAR(128) NOT NULL,
        role VARCHAR(64) NOT NULL,
        password_hash VARCHAR(256) NOT NULL,
        password_history TEXT NOT NULL DEFAULT '',
        password_changed_at TIMESTAMPTZ,
        mfa_secret TEXT,
        mfa_pending_activation BOOLEAN NOT NULL DEFAULT FALSE,
        failed_login_count INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        last_login_at TIMESTAMPTZ,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON public.platform_users_in_tenant(tenant_id)`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.platform_refresh_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        user_kind VARCHAR(16) NOT NULL,
        token_hash VARCHAR(128) UNIQUE NOT NULL,
        session_id UUID NOT NULL,
        ip VARCHAR(64),
        user_agent VARCHAR(512),
        mfa_verified BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        replaced_by_token_id UUID
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_refresh_user ON public.platform_refresh_tokens(user_id)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_refresh_session ON public.platform_refresh_tokens(session_id)`);

    await qr.query(`
      CREATE TABLE IF NOT EXISTS public.platform_audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        tenant_slug VARCHAR(64),
        actor_user_id UUID,
        actor_email VARCHAR(254),
        action VARCHAR(64) NOT NULL,
        resource_type VARCHAR(64) NOT NULL,
        resource_id VARCHAR(128),
        before_json JSONB,
        after_json JSONB,
        ip VARCHAR(64),
        user_agent VARCHAR(512),
        success BOOLEAN NOT NULL,
        error_message TEXT,
        latency_ms INTEGER,
        category VARCHAR(32) NOT NULL DEFAULT 'STANDARD'
      )
    `);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_platform_audit_ts ON public.platform_audit_log(timestamp DESC)`);
    await qr.query(`CREATE INDEX IF NOT EXISTS idx_platform_audit_action ON public.platform_audit_log(action)`);

    // WORM ant platform_audit_log
    await qr.query(`REVOKE UPDATE, DELETE ON public.platform_audit_log FROM PUBLIC`);
  }

  public async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP TABLE IF EXISTS public.platform_audit_log CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS public.platform_refresh_tokens CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS public.platform_users_in_tenant CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS public.platform_users CASCADE`);
    await qr.query(`DROP TABLE IF EXISTS public.platform_tenants CASCADE`);
  }
}
