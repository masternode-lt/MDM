import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Tenant PostgreSQL schemų valdymas (ADR-001, ADR-010).
 *
 * Veiksmai:
 *  - `provisionTenantSchema(schemaName)` — sukuria schemą, visas
 *    tenant lenteles ir taiko WORM (REVOKE UPDATE/DELETE ant audit_log).
 *  - `dropTenantSchema(schemaName)` — pašalina tenant'ą (CASCADE).
 *  - `applyMigrationsForTenant(...)` — paeiliui taiko migracijas
 *    (FOLLOWUP — kol kas viskas creates'inama provisionavime).
 */
@Injectable()
export class TenantSchemaService {
  private readonly logger = new Logger(TenantSchemaService.name);

  constructor(private readonly dataSource: DataSource) {}

  async provisionTenantSchema(schemaName: string): Promise<void> {
    if (!/^tenant_[a-z0-9_]+$/.test(schemaName)) {
      throw new Error(`Negaliojantis schemos pavadinimas: ${schemaName}`);
    }
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    try {
      await qr.startTransaction();
      await qr.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);

      // ===== Devices =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".devices (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          tenant_slug VARCHAR(64) NOT NULL,
          amapi_name VARCHAR(256),
          imei VARCHAR(32),
          serial_number VARCHAR(64),
          model VARCHAR(128),
          manufacturer VARCHAR(128),
          os_version VARCHAR(32),
          security_patch_level VARCHAR(16),
          enrollment_state VARCHAR(32) NOT NULL DEFAULT 'PENDING',
          policy_id UUID,
          last_sync_at TIMESTAMPTZ,
          battery_level INTEGER,
          storage_free_gb NUMERIC(8,2),
          compliance_state VARCHAR(32) NOT NULL DEFAULT 'UNKNOWN',
          tags TEXT[] DEFAULT '{}',
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await qr.query(`CREATE INDEX IF NOT EXISTS idx_${schemaName}_devices_imei ON "${schemaName}".devices(imei)`);
      await qr.query(`CREATE INDEX IF NOT EXISTS idx_${schemaName}_devices_serial ON "${schemaName}".devices(serial_number)`);

      // ===== Device commands =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".device_commands (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          device_id UUID NOT NULL REFERENCES "${schemaName}".devices(id) ON DELETE CASCADE,
          command_type VARCHAR(32) NOT NULL,
          status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
          params JSONB DEFAULT '{}'::jsonb,
          requested_by UUID,
          amapi_operation_name VARCHAR(256),
          result JSONB,
          error_message TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          executed_at TIMESTAMPTZ
        )
      `);

      // ===== Enrollment tokens =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".enrollment_tokens (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          token_value VARCHAR(128) NOT NULL UNIQUE,
          policy_id UUID,
          one_time BOOLEAN NOT NULL DEFAULT TRUE,
          used_at TIMESTAMPTZ,
          expires_at TIMESTAMPTZ NOT NULL,
          created_by UUID,
          qr_payload JSONB,
          batch_id UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      // ===== Policies =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".policies (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name VARCHAR(128) NOT NULL,
          description TEXT,
          kiosk_mode BOOLEAN NOT NULL DEFAULT FALSE,
          kiosk_app VARCHAR(128),
          allowed_apps JSONB DEFAULT '[]'::jsonb,
          blocked_features JSONB DEFAULT '{}'::jsonb,
          password_policy JSONB DEFAULT '{}'::jsonb,
          update_policy JSONB DEFAULT '{}'::jsonb,
          network_policy JSONB DEFAULT '{}'::jsonb,
          raw_amapi_json JSONB,
          version INTEGER NOT NULL DEFAULT 1,
          is_default BOOLEAN NOT NULL DEFAULT FALSE,
          created_by UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      // ===== App catalog =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".app_catalog (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          package_name VARCHAR(256) NOT NULL UNIQUE,
          display_name VARCHAR(256),
          icon_url TEXT,
          install_type VARCHAR(32) NOT NULL DEFAULT 'AVAILABLE',
          default_permission_policy VARCHAR(32) NOT NULL DEFAULT 'PROMPT',
          version_code BIGINT,
          notes TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      // ===== Audit log (WORM) =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".audit_log (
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
      await qr.query(`CREATE INDEX IF NOT EXISTS idx_${schemaName}_audit_ts ON "${schemaName}".audit_log(timestamp DESC)`);
      await qr.query(`CREATE INDEX IF NOT EXISTS idx_${schemaName}_audit_action ON "${schemaName}".audit_log(action)`);
      await qr.query(`CREATE INDEX IF NOT EXISTS idx_${schemaName}_audit_actor ON "${schemaName}".audit_log(actor_user_id)`);
      await qr.query(`CREATE INDEX IF NOT EXISTS idx_${schemaName}_audit_resource ON "${schemaName}".audit_log(resource_type, resource_id)`);

      // ===== SIEM configs (Sentinel + FortiSIEM per-tenant) =====
      // Žiūrėk: backend/src/migrations/1700000010000-SiemConfigTables.ts
      // `config` laukas — TEXT (ne JSONB), nes EncryptionService.encrypt()
      // grąžina `v1:iv:tag:ciphertext` formatą (jau ne JSON).
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".siem_configs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          adapter_name VARCHAR(32) NOT NULL,
          config TEXT NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          last_test_at TIMESTAMPTZ,
          last_test_success BOOLEAN,
          last_test_message TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT siem_configs_adapter_unique UNIQUE (adapter_name)
        )
      `);
      await qr.query(
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_siem_cfg_adapter ON "${schemaName}".siem_configs(adapter_name)`,
      );

      // ===== SIEM forward log (vienas įrašas per batch'ą) =====
      await qr.query(`
        CREATE TABLE IF NOT EXISTS "${schemaName}".siem_forward_log (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          adapter_name VARCHAR(32) NOT NULL,
          event_count INTEGER NOT NULL,
          success_count INTEGER NOT NULL,
          failure_count INTEGER NOT NULL,
          batch_id UUID NOT NULL,
          latency_ms INTEGER,
          error_message TEXT
        )
      `);
      await qr.query(
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_siem_fwd_ts ON "${schemaName}".siem_forward_log(timestamp DESC)`,
      );
      await qr.query(
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_siem_fwd_adapter ON "${schemaName}".siem_forward_log(adapter_name)`,
      );
      await qr.query(
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_siem_fwd_batch ON "${schemaName}".siem_forward_log(batch_id)`,
      );

      // ===== WORM apsauga =====
      // PostgreSQL: REVOKE UPDATE, DELETE iš dabartinio app role'o.
      // Pastaba: aplikacijos vartotojas turi būti `current_user`; jei
      // jis SUPERUSER — REVOKE neturi reikšmės (PG SUPERUSER bypass'ina).
      // Production'e — atskirti `mdm_app` ne-superuser vartotoją.
      await qr.query(`REVOKE UPDATE, DELETE ON "${schemaName}".audit_log FROM PUBLIC`);
      await qr.query(`
        DO $$
        DECLARE
          current_role_name TEXT;
        BEGIN
          SELECT current_user INTO current_role_name;
          EXECUTE format('REVOKE UPDATE, DELETE ON %I.audit_log FROM %I', '${schemaName}', current_role_name);
        EXCEPTION WHEN OTHERS THEN
          RAISE NOTICE 'WORM REVOKE: % (jei current_user yra SUPERUSER, REVOKE nepaveiks)', SQLERRM;
        END $$;
      `);

      await qr.commitTransaction();
      this.logger.log(`Tenant schema ${schemaName} sukurta su WORM apsauga`);
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }

  async dropTenantSchema(schemaName: string): Promise<void> {
    if (!/^tenant_[a-z0-9_]+$/.test(schemaName)) {
      throw new Error(`Negaliojantis schemos pavadinimas: ${schemaName}`);
    }
    await this.dataSource.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    this.logger.warn(`Tenant schema ${schemaName} PAŠALINTA`);
  }

  async collectStats(schemaName: string): Promise<{ users: number; devices: number; policies: number }> {
    const users = await this.dataSource.query(
      `SELECT COUNT(*)::int AS c FROM public.platform_users_in_tenant WHERE tenant_id = (SELECT id FROM public.platform_tenants WHERE schema_name = $1)`,
      [schemaName],
    );
    const devices = await this.dataSource.query(
      `SELECT COUNT(*)::int AS c FROM "${schemaName}".devices`,
    );
    const policies = await this.dataSource.query(
      `SELECT COUNT(*)::int AS c FROM "${schemaName}".policies`,
    );
    return {
      users: users[0]?.c ?? 0,
      devices: devices[0]?.c ?? 0,
      policies: policies[0]?.c ?? 0,
    };
  }
}
