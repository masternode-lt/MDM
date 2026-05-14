import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../../src/app.module';
import { buildValidationPipe } from '../../src/common/pipes/validation.pipe';

/**
 * Saugumo regresijos suite — input validacijos atakos.
 *
 * KSRA / OWASP A03:2021 (Injection), A05 (Security Misconfiguration).
 * Atitinka SECURITY-REVIEW.md 2.3 skiltį.
 */
describe('Security: input validacijos atakos (e2e)', () => {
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

  it('XSS payload el. paštai login'e → atmesta validacijos', async () => {
    const payloads = [
      '<script>alert(1)</script>@x.com',
      'admin@x.com<svg/onload=alert(1)>',
      '"><img src=x onerror=alert(1)>@x.com',
    ];
    for (const email of payloads) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: 'whatever' });
      expect([400, 401]).toContain(res.status);
    }
  });

  it('Path traversal slug parametre → atmesta', async () => {
    const payloads = ['../../etc/passwd', '..%2F..%2Fetc%2Fpasswd', '../public.platform_users'];
    for (const slug of payloads) {
      const res = await request(app.getHttpServer())
        .get(`/api/tenants/${slug}/devices`);
      expect([400, 401, 403, 404]).toContain(res.status);
      expect(res.status).not.toBe(500);
    }
  });

  it('Didelis payload (>1MB) → 413 Payload Too Large arba 400', async () => {
    const huge = 'A'.repeat(2 * 1024 * 1024); // 2 MB
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'x@y.lt', password: huge });
    expect([400, 401, 413, 422]).toContain(res.status);
  });

  it('Deep nested JSON (1000 levels) → atmesta', async () => {
    // Konstruktas: { a: { a: { a: ... } } }
    let obj: any = { v: 1 };
    for (let i = 0; i < 1000; i++) obj = { a: obj };
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(obj);
    expect([400, 401, 413, 422]).toContain(res.status);
  });

  it('Content-Type: text/plain ant JSON endpoint'o → 400/415', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Content-Type', 'text/plain')
      .send('email=x@y.lt&password=test');
    expect([400, 401, 415]).toContain(res.status);
  });
});
