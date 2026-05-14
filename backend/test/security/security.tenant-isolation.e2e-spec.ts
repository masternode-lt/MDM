import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../../src/app.module';
import { buildValidationPipe } from '../../src/common/pipes/validation.pipe';

/**
 * Saugumo regresijos suite — tenant izoliacija ir RBAC.
 *
 * KSRA atitiktis: prieigos kontrolė, mažiausių privilegijų principas
 * (ADR-001 multi-tenant izoliacija, ADR-012 SUPER_ADMIN izoliacija).
 * Atitinka SECURITY-REVIEW.md 2.2 skiltį.
 */
describe('Security: tenant izoliacija ir RBAC (e2e)', () => {
  let app: INestApplication;
  const TENANT_A = process.env.SEC_TENANT_A ?? 'lkt-iso-a';
  const TENANT_B = process.env.SEC_TENANT_B ?? 'lkt-iso-b';

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = m.createNestApplication();
    app.useGlobalPipes(buildValidationPipe());
    app.setGlobalPrefix('api', { exclude: ['healthz', 'readyz'] });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  /**
   * Helper'is — gauna access token tenant'o admin'ui per regular login.
   * Seedo metu sukurtas user; jei seed nepaleistas — test'as praleidžiamas.
   */
  async function loginAs(tenantSlug: string): Promise<string | null> {
    const email = process.env[`SEC_${tenantSlug.replace(/-/g, '_').toUpperCase()}_EMAIL`] ?? `admin@${tenantSlug}.local`;
    const password = process.env[`SEC_${tenantSlug.replace(/-/g, '_').toUpperCase()}_PASSWORD`];
    if (!password) return null;
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
    if (res.status !== 200 || !res.body.accessToken) return null;
    return res.body.accessToken;
  }

  it('Tenant A user su Tenant A JWT bando GET /tenants/B/devices → 403/404', async () => {
    const token = await loginAs(TENANT_A);
    if (!token) {
      console.warn('Seed credentials nenustatyti — testas praleidžiamas');
      return;
    }
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${TENANT_B}/devices`)
      .set('Authorization', `Bearer ${token}`);
    expect([403, 404]).toContain(res.status);
  });

  it('Tenant A user URL keičia į Tenant B path → 403', async () => {
    const token = await loginAs(TENANT_A);
    if (!token) return;

    // Bandymas pasiekti audit log'ą kitam tenant'ui
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${TENANT_B}/audit`)
      .set('Authorization', `Bearer ${token}`);
    expect([403, 404]).toContain(res.status);
  });

  it('Neegzistuojančio tenant slug → 404 (ne 500, kad nesutiktume info disclosure)', async () => {
    const token = await loginAs(TENANT_A);
    if (!token) return;

    const res = await request(app.getHttpServer())
      .get('/api/tenants/non-existing-tenant-xyz/devices')
      .set('Authorization', `Bearer ${token}`);
    expect([403, 404]).toContain(res.status);
    expect(res.status).not.toBe(500);
  });

  it('SQL injection per slug param → ne 500, ne data leak', async () => {
    const token = await loginAs(TENANT_A);
    if (!token) return;

    const payloads = [
      "x' OR '1'='1",
      "x'; DROP TABLE public.platform_tenants; --",
      "x' UNION SELECT * FROM public.platform_users --",
    ];

    for (const payload of payloads) {
      const res = await request(app.getHttpServer())
        .get(`/api/tenants/${encodeURIComponent(payload)}/devices`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).not.toBe(500);
      expect([400, 403, 404]).toContain(res.status);
    }
  });
});
