import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../src/app.module';
import { buildValidationPipe } from '../src/common/pipes/validation.pipe';
import { TenantsService } from '../src/modules/tenants/tenants.service';
import { UsersService } from '../src/modules/users/users.service';
import { EnvService } from '../src/config/env.validation';

/**
 * ============================================================
 * KRITINIS TESTAS — Multi-tenant izoliacija (PROMPT.md 2.1, ADR-001)
 * ============================================================
 *
 * Scenarijus:
 *  1. Sukuriami DU tenant'ai: `lkt-iso-a` ir `lkt-iso-b`.
 *  2. Kiekvienam — po `TENANT_ADMIN` vartotoją.
 *  3. Pasirašom JWT'us "iš anksto" (tiesiai per JwtService — nesimuliuojam
 *     pilno MFA flow, kad testas būtų tiesioginis ir greitas).
 *  4. Tikriname kelis scenarijus:
 *     a) Tenant A admin GET /api/tenants/lkt-iso-b/devices → 403
 *     b) Tenant A admin GET /api/tenants/lkt-iso-b/users   → 403
 *     c) Tenant A admin POST /api/tenants/lkt-iso-b/policies → 403
 *     d) Tenant A admin GET /api/tenants/lkt-iso-b/audit → 403
 *     e) Tenant A admin GET /api/tenants/lkt-iso-a/devices → 200
 *        (kontrolinis — savo tenant'as pasiekiamas)
 *     f) SUPER_ADMIN (sufabrikuotas JWT) GET /api/tenants/lkt-iso-a/devices → 403
 *        (ADR-012 — SUPER_ADMIN negali matyti tenant turinio)
 *
 * Bet kuris (a)–(d) ir (f) scenarijaus pažeidimas yra BLOCKER — saugumo bug'as.
 */
describe('Tenant izoliacija (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let env: EnvService;
  const slugA = 'lkt-iso-a';
  const slugB = 'lkt-iso-b';
  let adminAJwt: string;
  let adminBJwt: string;
  let superAdminJwt: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(buildValidationPipe());
    app.setGlobalPrefix('api', { exclude: ['healthz', 'readyz'] });
    await app.init();

    jwt = app.get(JwtService);
    env = app.get(EnvService);

    const tenants = app.get(TenantsService);
    const users = app.get(UsersService);

    // Sukuriam tenant'us (idempotent — jei jau yra, paima esamus)
    let tenantA;
    try {
      tenantA = await tenants.findBySlug(slugA);
    } catch {
      tenantA = await tenants.create({ slug: slugA, name: 'Iso A' });
    }
    let tenantB;
    try {
      tenantB = await tenants.findBySlug(slugB);
    } catch {
      tenantB = await tenants.create({ slug: slugB, name: 'Iso B' });
    }

    const password = 'Iso!T3stPassword2026';
    let userA;
    try {
      userA = await users.createTenantUser(slugA, {
        email: `admin-${slugA}@iso.local`,
        fullName: 'Admin A',
        role: 'TENANT_ADMIN',
        password,
      });
    } catch {
      const list = await users.listTenantUsers(slugA);
      userA = list.find((u) => u.email === `admin-${slugA}@iso.local`)!;
    }

    let userB;
    try {
      userB = await users.createTenantUser(slugB, {
        email: `admin-${slugB}@iso.local`,
        fullName: 'Admin B',
        role: 'TENANT_ADMIN',
        password,
      });
    } catch {
      const list = await users.listTenantUsers(slugB);
      userB = list.find((u) => u.email === `admin-${slugB}@iso.local`)!;
    }

    const secret = env.getOrThrow('JWT_ACCESS_SECRET');
    adminAJwt = await jwt.signAsync(
      {
        sub: userA.id,
        email: userA.email,
        role: 'TENANT_ADMIN',
        tenantId: tenantA.id,
        tenantSlug: slugA,
        mfaVerified: true,
        sessionId: '11111111-1111-1111-1111-111111111111',
      },
      { secret, expiresIn: '15m' },
    );
    adminBJwt = await jwt.signAsync(
      {
        sub: userB.id,
        email: userB.email,
        role: 'TENANT_ADMIN',
        tenantId: tenantB.id,
        tenantSlug: slugB,
        mfaVerified: true,
        sessionId: '22222222-2222-2222-2222-222222222222',
      },
      { secret, expiresIn: '15m' },
    );
    superAdminJwt = await jwt.signAsync(
      {
        sub: '00000000-0000-0000-0000-000000000000',
        email: 'super@platform.local',
        role: 'SUPER_ADMIN',
        tenantId: null,
        tenantSlug: null,
        mfaVerified: true,
        sessionId: '33333333-3333-3333-3333-333333333333',
      },
      { secret, expiresIn: '15m' },
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('(a) Tenant A admin NEGALI matyti tenant B įrenginių', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${slugB}/devices`)
      .set('Authorization', `Bearer ${adminAJwt}`);
    expect(res.status).toBe(403);
  });

  it('(b) Tenant A admin NEGALI matyti tenant B vartotojų', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${slugB}/users`)
      .set('Authorization', `Bearer ${adminAJwt}`);
    expect(res.status).toBe(403);
  });

  it('(c) Tenant A admin NEGALI kurti politikos tenant B kontekste', async () => {
    const res = await request(app.getHttpServer())
      .post(`/api/tenants/${slugB}/policies`)
      .set('Authorization', `Bearer ${adminAJwt}`)
      .send({ name: 'Bandymas', kioskMode: false });
    expect(res.status).toBe(403);
  });

  it('(d) Tenant A admin NEGALI matyti tenant B audit log\'o', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${slugB}/audit`)
      .set('Authorization', `Bearer ${adminAJwt}`);
    expect(res.status).toBe(403);
  });

  it('(e) Tenant A admin GALI matyti SAVO įrenginius (kontrolinis)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${slugA}/devices`)
      .set('Authorization', `Bearer ${adminAJwt}`);
    if (res.status !== 200) {
      // eslint-disable-next-line no-console
      console.error('Tenant A devices klaida:', res.status, JSON.stringify(res.body));
    }
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('(f) SUPER_ADMIN NEGALI pasiekti tenant turinio (ADR-012)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${slugA}/devices`)
      .set('Authorization', `Bearer ${superAdminJwt}`);
    expect(res.status).toBe(403);
  });

  it('Tenant B admin GALI matyti SAVO įrenginius (simetriška kontrolė)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/tenants/${slugB}/devices`)
      .set('Authorization', `Bearer ${adminBJwt}`);
    expect(res.status).toBe(200);
  });
});
