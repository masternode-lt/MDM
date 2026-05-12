import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tenant schemos šablono migracija.
 *
 * Ši migracija NIEKO nedaro auto-deploy'me — ji yra "no-op", nes
 * tenant schemos kuriamos dinamiškai per `TenantSchemaService.provisionTenantSchema()`
 * runtime'e, kai SUPER_ADMIN sukuria naują tenant'ą per `/platform/tenants` POST'ą.
 *
 * Migracijos failas egzistuoja kaip:
 *   1) Dokumentacija (kokia struktūra kuriama tenant schemoje)
 *   2) Versijos žymeklis — jei reikės atnaujinti visus tenant'us prie naujesnės
 *      schemos versijos, šito failo `up()` bus naudojamas konkrečiai schemai
 *      pritaikyti per `applyMigrationsForTenant(slug)` (ADR-009).
 *
 * Konkreti SQL'o struktūra — žr. `TenantSchemaService.provisionTenantSchema()`.
 */
export class TenantSchemaTemplate1700000001000 implements MigrationInterface {
  name = 'TenantSchemaTemplate1700000001000';

  public async up(_qr: QueryRunner): Promise<void> {
    // No-op: tenant schemos kuriamos dinamiškai per `TenantSchemaService`.
    // Žr. backend/src/modules/tenants/tenant-schema.service.ts
  }

  public async down(_qr: QueryRunner): Promise<void> {
    // No-op: tenant schemos pašalinamos per `dropTenantSchema(slug)`.
  }
}
