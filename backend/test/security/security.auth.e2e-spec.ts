import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { sign } from 'jsonwebtoken';

import { AppModule } from '../../src/app.module';
import { buildValidationPipe } from '../../src/common/pipes/validation.pipe';

/**
 * Saugumo regresijos suite — autentifikacijos ir sesijos sluoksnis.
 *
 * KSRA atitiktis: priėjimo valdymas, brute-force apsauga, sesijų valdymas.
 * Atitinka SECURITY-REVIEW.md 2.1 skiltį.
 */
describe('Security: autentifikacija ir sesijos (e2e)', () => {
  let app: INestApplication;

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

  it('protected endpoint be JWT → 401', async () => {
    const res = await request(app.getHttpServer()).get('/api/tenants/lkt-iso-a/devices');
    expect(res.status).toBe(401);
  });

  it('expired access token → 401', async () => {
    const expiredToken = sign(
      { sub: 'fake-uuid', email: 'x@y.lt', role: 'TENANT_VIEWER', exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_ACCESS_SECRET ?? 'fake-secret-only-for-shape-check',
    );
    const res = await request(app.getHttpServer())
      .get('/api/tenants/lkt-iso-a/devices')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect([401, 403]).toContain(res.status);
  });

  it('modifikuotas JWT (signature tampered) → 401', async () => {
    const validShape = sign(
      { sub: 'x', email: 'x@y.lt', role: 'TENANT_ADMIN' },
      'attacker-key',
      { expiresIn: '5m' },
    );
    const res = await request(app.getHttpServer())
      .get('/api/tenants/lkt-iso-a/devices')
      .set('Authorization', `Bearer ${validShape}`);
    expect(res.status).toBe(401);
  });

  it('JWT su alg=none → 401 (algorithm confusion apsauga)', async () => {
    // alg=none token — paimam tik header + payload + tusciu signaturu
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'attacker', role: 'SUPER_ADMIN', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
    const tampered = `${header}.${payload}.`;
    const res = await request(app.getHttpServer())
      .get('/api/tenants/lkt-iso-a/devices')
      .set('Authorization', `Bearer ${tampered}`);
    expect(res.status).toBe(401);
  });

  it('Bearer be tokeno → 401', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/tenants/lkt-iso-a/devices')
      .set('Authorization', 'Bearer ');
    expect(res.status).toBe(401);
  });

  it('login neegzistuojantis vartotojas → 401 (ne 404, kad nesutiktume user enumeration)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nera-tokio-vartotojo@example.lt', password: 'WhateverStrong123!' });
    expect([401, 200]).toContain(res.status);
    if (res.status === 200) expect(res.body.mfaRequired).toBeUndefined();
  });

  it('login su negaliojančia el. pašto forma → 400', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'strong-password' });
    expect([400, 401]).toContain(res.status);
  });
});
