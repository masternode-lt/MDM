import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SIEM lentelių pridėjimas:
 *  - `siem_configs` — per-tenant adapter'ių konfigūracijos
 *    (Sentinel + FortiSIEM JSON'as šifruotas su EncryptionService AES-256-GCM)
 *  - `siem_forward_log` — vienas įrašas PER BATCH (ne per įvykį); naudojama
 *    SOC dashboardui ir troubleshooting'ui
 *
 * SVARBU: šios lentelės yra TENANT-SCOPED. Kiekvienam tenant'ui sukuriamos
 * dinamiškai per `TenantSchemaService.provisionTenantSchema()` (papildėm ten).
 *
 * Šis migracijos failas:
 *  1) Yra versijos žymeklis (jei vėliau reikės migrate'inti esamus tenant'us)
 *  2) Sukuria lenteles VISIEMS jau esamiems tenant'ams (idempotent — `IF NOT EXISTS`)
 *  3) `down()` — pašalina lenteles iš visų tenant'ų schemų
 *
 * Naujiems tenant'ams — lentelės sukuriamos `TenantSchemaService` provisioning'e.
 */
export class SiemConfigTables1700000010000 implements MigrationInterface {
  name = 'SiemConfigTables1700000010000';

  public async up(qr: QueryRunner): Promise<void> {
    // Iteruojam per visus esamus tenant schemus ir pridedame lenteles
    const tenants = (await qr.query(
      `SELECT schema_name FROM public.platform_tenants WHERE is_active = TRUE`,
    )) as Array<{ schema_name: string }>;

    for (const t of tenants) {
      const schema = t.schema_name;
      if (!/^tenant_[a-z0-9_]+$/.test(schema)) {
        // Saugumas — skip'inam, jei pavadinimas neatitinka standartinio formato
        continue;
      }
      await this.createSiemTablesInSchema(qr, schema);
    }
  }

  public async down(qr: QueryRunner): Promise<void> {
    const tenants = (await qr.query(
      `SELECT schema_name FROM public.platform_tenants`,
    )) as Array<{ schema_name: string }>;

    for (const t of tenants) {
      const schema = t.schema_name;
      if (!/^tenant_[a-z0-9_]+$/.test(schema)) continue;
      await qr.query(`DROP TABLE IF EXISTS "${schema}".siem_forward_log CASCADE`);
      await qr.query(`DROP TABLE IF EXISTS "${schema}".siem_configs CASCADE`);
    }
  }

  /**
   * Kelias daugkartiniam panaudojimui — `TenantSchemaService` taip pat
   * kviečia tą patį SQL'ą naujiems tenant'ams. Sąmoningai duplikuojam
   * čia, nes migracijoms neturime DI access'o į service'ą.
   */
  private async createSiemTablesInSchema(qr: QueryRunner, schema: string): Promise<void> {
    // ===== siem_configs =====
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "${schema}".siem_configs (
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
      `CREATE INDEX IF NOT EXISTS idx_${schema}_siem_cfg_adapter ON "${schema}".siem_configs(adapter_name)`,
    );

    // ===== siem_forward_log =====
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "${schema}".siem_forward_log (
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
      `CREATE INDEX IF NOT EXISTS idx_${schema}_siem_fwd_ts ON "${schema}".siem_forward_log(timestamp DESC)`,
    );
    await qr.query(
      `CREATE INDEX IF NOT EXISTS idx_${schema}_siem_fwd_adapter ON "${schema}".siem_forward_log(adapter_name)`,
    );
    await qr.query(
      `CREATE INDEX IF NOT EXISTS idx_${schema}_siem_fwd_batch ON "${schema}".siem_forward_log(batch_id)`,
    );
  }
}
