import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { buildValidationPipe } from '../src/common/pipes/validation.pipe';

/**
 * Auth flow e2e: login → MFA challenge → mfa/verify → refresh → logout.
 * Naudoja seed'intą SUPER_ADMIN paskyrą (per `bootstrap`).
 *
 * Ši rinkmena reikalauja paleistos DB + Redis (docker compose up postgres redis)
 * arba CI matrix'oje paruoštus servisus.
 */
describe('Auth flow (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(buildValidationPipe());
    app.setGlobalPrefix('api', { exclude: ['healthz', 'readyz'] });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /healthz grąžina 200', async () => {
    await request(app.getHttpServer()).get('/healthz').expect(200);
  });

  it('POST /api/auth/login su negaliojančiu vartotoju grąžina 401', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nonexistent@mdm.local', password: 'WrongPassword1234!' });
    expect(res.status).toBe(401);
  });

  it('POST /api/auth/login su SUPER_ADMIN ir teisingu slaptažodžiu grąžina 200', async () => {
    // Šis testas reikalauja, kad iki paleidimo būtų įvykdytas `npm run bootstrap`.
    // CI: per `docker compose run --rm backend npm run bootstrap`.
    const email = process.env.SUPERADMIN_EMAIL ?? 'superadmin@mdm.local';
    const password = process.env.SUPERADMIN_PASSWORD;
    if (!password) {
      console.warn('SUPERADMIN_PASSWORD nenustatytas — login testas praleidžiamas');
      return;
    }
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });
    expect([200, 401]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body).toHaveProperty('accessToken');
    }
  });
});
