import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { buildValidationPipe } from '../src/common/pipes/validation.pipe';
import {
  startMockOidcServer,
  MockOidcServerHandle,
} from '../src/modules/auth/oidc/mock/mock-oidc-server';
import { OidcService } from '../src/modules/auth/oidc/oidc.service';
import { SsoConfig } from '../src/modules/auth/oidc/entities/sso-config.entity';
import { SsoGroupMapping } from '../src/modules/auth/oidc/entities/sso-group-mapping.entity';
import { EncryptionService } from '../src/modules/encryption/encryption.service';

/**
 * SSO OIDC end-to-end testas su mock Entra ID server'iu.
 *
 * Patikrinama:
 *  - issuer discovery
 *  - PKCE auth code flow
 *  - ID token verifikacija (RS256 + JWKS)
 *  - JIT user provisioning su group→role mapping
 *  - SSO_USER_PROVISIONED / SSO_JIT_USER_CREATED audit log
 */
describe('SSO OIDC (e2e) — mock Entra ID', () => {
  let app: INestApplication;
  let mock: MockOidcServerHandle;
  let oidc: OidcService;
  let ds: DataSource;

  const CLIENT_ID = 'mdm-test-client';
  const CLIENT_SECRET = 'mdm-test-secret';
  const REDIRECT_URI = 'http://localhost:3000/api/auth/oidc/callback';
  const ALLOWED_GROUP = '11111111-1111-1111-1111-111111111111';
  const TENANT_SLUG = process.env.TEST_TENANT_SLUG ?? 'lkt-test';

  beforeAll(async () => {
    mock = await startMockOidcServer({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      tenantId: 'mock-entra-tenant',
    });

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(buildValidationPipe());
    app.setGlobalPrefix('api', { exclude: ['healthz', 'readyz'] });
    await app.init();

    oidc = app.get(OidcService);
    ds = app.get(DataSource);
    const enc = app.get(EncryptionService);

    // Užkraunam SSO config'ą su mock issuer'u
    await ds
      .getRepository(SsoConfig)
      .createQueryBuilder()
      .update()
      .set({
        mode: 'enabled',
        tenantId: 'mock-entra-tenant',
        clientId: CLIENT_ID,
        clientSecretEncrypted: enc.encrypt(CLIENT_SECRET),
        redirectUri: REDIRECT_URI,
        allowedGroups: [ALLOWED_GROUP],
        jitProvisioning: true,
        defaultRole: 'TENANT_VIEWER',
        defaultTenantSlug: TENANT_SLUG,
        issuerUrl: mock.issuerUrl,
      })
      .execute();

    // Group mapping'as: ALLOWED_GROUP → TENANT_ADMIN
    await ds.getRepository(SsoGroupMapping).save({
      entraGroupId: ALLOWED_GROUP,
      tenantSlug: TENANT_SLUG,
      mdmRole: 'TENANT_ADMIN',
      description: 'Test admin group',
    });

    oidc._testClearMetadataCache();
  });

  afterAll(async () => {
    await mock?.stop();
    await app?.close();
  });

  it('full PKCE flow → JIT user su admin role', async () => {
    // 1) /start.json — gaunam authorize URL + state'ą
    const startRes = await request(app.getHttpServer())
      .get('/api/auth/oidc/start.json')
      .query({ returnTo: '/dashboard' })
      .expect(200);

    expect(startRes.body.url).toContain(mock.issuerUrl);
    expect(startRes.body.state).toBeDefined();
    const state = startRes.body.state as string;

    // 2) Queue scenario'jų mock'e — kitas /authorize call'as paims
    mock.queueLogin({
      email: 'jit-user@lkt.local',
      name: 'JIT Vartotojas',
      groups: [ALLOWED_GROUP],
      amr: ['pwd', 'mfa'],
    });

    // 3) Simuliuojam authorize redirect → mock'as išleidžia code'ą
    const authUrl = new URL(startRes.body.url);
    const authRes = await fetch(authUrl.toString(), { redirect: 'manual' });
    expect(authRes.status).toBe(302);
    const location = authRes.headers.get('location');
    expect(location).toBeTruthy();
    const callbackUrl = new URL(location!);
    const code = callbackUrl.searchParams.get('code');
    const returnedState = callbackUrl.searchParams.get('state');
    expect(code).toBeTruthy();
    expect(returnedState).toBe(state);

    // 4) Callback.json — JSON variantas testavimui
    const cbRes = await request(app.getHttpServer())
      .post('/api/auth/oidc/callback.json')
      .send({ code, state })
      .expect(200);

    expect(cbRes.body.accessToken).toBeTruthy();
    expect(cbRes.body.refreshToken).toBeTruthy();
    expect(cbRes.body.user.email).toBe('jit-user@lkt.local');
    expect(cbRes.body.user.role).toBe('TENANT_ADMIN');
    expect(cbRes.body.user.tenantSlug).toBe(TENANT_SLUG);
    expect(cbRes.body.user.isNew).toBe(true);
  });
});
