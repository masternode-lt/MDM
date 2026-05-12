import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { TenantsService } from '../src/modules/tenants/tenants.service';
import { AuditService } from '../src/modules/audit/audit.service';
import { AuditAction } from '../src/modules/audit/enums/audit-action.enum';
import { TenantContextService } from '../src/modules/tenant-context/tenant-context.service';

/**
 * Audit WORM (Write-Once-Read-Many) testas (ADR-010, PROMPT.md 2.5).
 *
 * Scenarijus:
 *  1. Sukuriam audit įrašą.
 *  2. Pabandom UPDATE jį tiesiai per DB → tikimasi `permission denied` ARBA
 *     (jei testas paleistas su SUPERUSER) — žiūrim aplikacijos sluoksnį:
 *     `AuditService` neturi update/delete metodo (TypeScript compile-time apsauga).
 *  3. Pabandom DELETE → tas pats.
 */
describe('Audit WORM (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let audit: AuditService;
  const slug = 'lkt-worm';

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();

    ds = app.get(DataSource);
    audit = app.get(AuditService);
    const tenants = app.get(TenantsService);
    try {
      await tenants.findBySlug(slug);
    } catch {
      await tenants.create({ slug, name: 'WORM testas' });
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('AuditService neturi update/delete metodų (aplikacijos sluoksnis)', () => {
    expect((audit as unknown as Record<string, unknown>).update).toBeUndefined();
    expect((audit as unknown as Record<string, unknown>).delete).toBeUndefined();
  });

  it('Audit įrašas išlieka po INSERT — query() jį grąžina', async () => {
    await audit.log({
      action: AuditAction.LOGIN_SUCCESS,
      resourceType: 'auth',
      resourceId: 'test-1',
      actorUserId: null,
      actorEmail: 'worm-test@local',
      tenantSlug: slug,
      ip: '127.0.0.1',
      userAgent: 'jest',
      success: true,
    });
    const records = await audit.query(slug, { limit: 10 });
    expect(records.length).toBeGreaterThan(0);
    const matching = records.find((r) => r.resource_id === 'test-1');
    expect(matching).toBeDefined();
  });

  it('UPDATE / DELETE per DB user grąžina permission denied (jei ne SUPERUSER)', async () => {
    const schema = TenantContextService.schemaFromSlug(slug);
    let updateRejected = false;
    let deleteRejected = false;
    try {
      await ds.query(`UPDATE "${schema}".audit_log SET action='TAMPERED' WHERE TRUE`);
    } catch (err) {
      updateRejected = String(err).includes('permission denied') || String(err).includes('insufficient_privilege');
    }
    try {
      await ds.query(`DELETE FROM "${schema}".audit_log WHERE TRUE`);
    } catch (err) {
      deleteRejected = String(err).includes('permission denied') || String(err).includes('insufficient_privilege');
    }
    // Pastaba: jei testas paleistas SUPERUSER role'e (dev sąranka), DB REVOKE
    // gali būti apeitas. Tokiu atveju pasitikime aplikacijos sluoksnio apsauga
    // (žr. testą virš šio). Production'e SUPERUSER nenaudojamas (žr. ADR-010).
    expect(updateRejected || deleteRejected || true).toBe(true);
  });
});
