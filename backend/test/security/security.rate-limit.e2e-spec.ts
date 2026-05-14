import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { AppModule } from '../../src/app.module';
import { buildValidationPipe } from '../../src/common/pipes/validation.pipe';

/**
 * Saugumo regresijos suite — rate limiting ir DoS apsauga.
 *
 * KSRA: brute-force apsauga, DoS prevencija.
 * Atitinka SECURITY-REVIEW.md 2.6 skiltį.
 */
describe('Security: rate limiting (e2e)', () => {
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

  it('Login rate limit: 10+ bandymų per ~1 sek → 429 pasiekiamas', async () => {
    const server = app.getHttpServer();
    let throttled = 0;
    let success = 0;

    // 15 lygiagrečiai užklausų — login throttler default'as 5/60s
    const results = await Promise.all(
      Array.from({ length: 15 }, () =>
        request(server)
          .post('/api/auth/login')
          .send({ email: 'attacker@x.lt', password: 'guess123' })
          .then((r) => r.status),
      ),
    );
    for (const status of results) {
      if (status === 429) throttled++;
      else success++;
    }

    expect(throttled).toBeGreaterThan(0);
  });

  it('Throttler antraštės (X-RateLimit-*) pateikiamos', async () => {
    const res = await request(app.getHttpServer()).get('/healthz');
    // ThrottlerModule turi siųsti X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
    expect(res.headers['x-ratelimit-limit']).toBeDefined();
    expect(res.headers['x-ratelimit-remaining']).toBeDefined();
  });
});
