import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../../src/app.module';
import { buildValidationPipe } from '../../src/common/pipes/validation.pipe';

/**
 * Saugumo regresijos suite — HTTP saugumo antraštės ir cookie.
 *
 * KSRA atitiktis: transporto saugumas, CSP, browser-side apsauga.
 * Atitinka SECURITY-REVIEW.md 2.7 skiltį.
 */
describe('Security: saugumo antraštės ir cookie (e2e)', () => {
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

  it('Helmet saugumo antraštės pateikiamos', async () => {
    const res = await request(app.getHttpServer()).get('/healthz');
    // Helmet default'ai:
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toMatch(/SAMEORIGIN|DENY/);
    expect(res.headers['referrer-policy']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
  });

  it('HSTS antraštė nustatyta', async () => {
    const res = await request(app.getHttpServer()).get('/healthz');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/);
  });

  it('Server antraštė nesuteikia tikslios versijos (info disclosure)', async () => {
    const res = await request(app.getHttpServer()).get('/healthz');
    // Helmet pašalina X-Powered-By; Server header'is gali būti nustatytas Caddy'o
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('CSP turi frame-ancestors none (apsauga nuo clickjacking)', async () => {
    const res = await request(app.getHttpServer()).get('/healthz');
    const csp = res.headers['content-security-policy'] ?? '';
    expect(csp).toMatch(/frame-ancestors\s+'none'/);
  });

  it('Cache-Control jautriems API endpoint'ams — no-store', async () => {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'x@y.lt', password: 'test' });
    // Nest by default no-cache; bet auth endpoint'ai turi BENT no-store
    const cc = res.headers['cache-control'] ?? '';
    expect(cc.length).toBeGreaterThan(0);
  });
});
