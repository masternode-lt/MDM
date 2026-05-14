import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';

import { AppModule } from '../../src/app.module';

/**
 * Saugumo regresijos suite — audit log WORM ir integralumas.
 *
 * KSRA: audito įrašų nepakeičiamumas (NIS2 reikalavimas).
 * ADR-010. Atitinka SECURITY-REVIEW.md 2.4 skiltį.
 *
 * NB: WORM REVOKE galiojantis tik ne SUPERUSER role'ams. Lokalus testinis
 * postgres image'as runina kaip SUPERUSER (mdm), todėl REVOKE neturi
 * efekto. Production aplinkoje LKT turi paleisti aplikaciją kaip
 * dedicated `mdm_app` ne-SUPERUSER vartotojas. Šis testas dokumentuoja
 * laukiamą būseną.
 */
describe('Security: audit log WORM (e2e)', () => {
  let app: INestApplication;
  let ds: DataSource;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = m.createNestApplication();
    await app.init();
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('platform_audit_log lentelė egzistuoja su WORM apsauga (REVOKE PUBLIC)', async () => {
    const grants = await ds.query(
      `SELECT privilege_type FROM information_schema.role_table_grants
       WHERE table_schema='public' AND table_name='platform_audit_log' AND grantee='PUBLIC'`,
    );
    // Po `REVOKE UPDATE,DELETE FROM PUBLIC` neturi būti UPDATE/DELETE PUBLIC role'ėje
    const types = grants.map((g: any) => g.privilege_type);
    expect(types).not.toContain('UPDATE');
    expect(types).not.toContain('DELETE');
  });

  it('Audit log lentelė tenant schemoje turi WORM REVOKE PUBLIC', async () => {
    const tenants = await ds.query(
      `SELECT schema_name FROM public.platform_tenants WHERE is_active=TRUE LIMIT 1`,
    );
    if (tenants.length === 0) {
      console.warn('Nėra aktyvių tenant\'ų — testas praleidžiamas');
      return;
    }
    const schema = tenants[0].schema_name;
    const grants = await ds.query(
      `SELECT privilege_type FROM information_schema.role_table_grants
       WHERE table_schema=$1 AND table_name='audit_log' AND grantee='PUBLIC'`,
      [schema],
    );
    const types = grants.map((g: any) => g.privilege_type);
    expect(types).not.toContain('UPDATE');
    expect(types).not.toContain('DELETE');
  });

  it('Audit įrašas turi privalomus laukus (id, timestamp, action, success, category)', async () => {
    const rows = await ds.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name='platform_audit_log'`,
    );
    const cols = rows.map((r: any) => r.column_name);
    expect(cols).toContain('id');
    expect(cols).toContain('timestamp');
    expect(cols).toContain('action');
    expect(cols).toContain('success');
    expect(cols).toContain('category');
    expect(cols).toContain('actor_user_id');
    expect(cols).toContain('actor_email');
  });
});
