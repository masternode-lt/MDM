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
import { EncryptionService } from '../src/modules/encryption/encryption.service';

/**
 * Vartotojas, kuris nepriklauso jokiai `SSO_ALLOWED_GROUPS` grupei,
 * turi gauti 403 Forbidden ir SSO_DISALLOWED_GROUP audit log'ą.
 */
describe('SSO — disallowed group → 403 (e2e)', () => {
  let app: INestApplication;
  let mock: MockOidcServerHandle;
  let oidc: OidcService;

  const CLIENT_ID = 'mdm-disallow-test';
  const CLIENT_SECRET = 'mdm-disallow-secret';
  const REDIRECT_URI = 'http://localhost:3000/api/auth/oidc/callback';
  const ALLOWED_GROUP = '33333333-3333-3333-3333-333333333333';
  const TENANT_SLUG = process.env.TEST_TENANT_SLUG ?? 'lkt-test';

  beforeAll(async () => {
    mock = await startMockOidcServer({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      tenantId: 'mock-disallow',
    });

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(buildValidationPipe());
    app.setGlobalPrefix('api', { exclude: ['healthz', 'readyz'] });
    await app.init();

    const ds = app.get(DataSource);
    oidc = app.get(OidcService);
    const enc = app.get(EncryptionService);

    await ds
      .getRepository(SsoConfig)
      .createQueryBuilder()
      .update()
      .set({
        mode: 'enabled',
        tenantId: 'mock-disallow',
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

    oidc._testClearMetadataCache();
  });

  afterAll(async () => {
    await mock?.stop();
    await app?.close();
  });

  it('vartotojas ne leistinoje grupėje → 403', async () => {
    const startRes = await request(app.getHttpServer())
      .get('/api/auth/oidc/start.json')
      .expect(200);

    mock.queueLogin({
      email: 'outsider@external.com',
      groups: ['99999999-9999-9999-9999-999999999999'], // kita grupė
      amr: ['pwd', 'mfa'],
    });

    const authUrl = new URL(startRes.body.url);
    const authRes = await fetch(authUrl.toString(), { redirect: 'manual' });
    const location = authRes.headers.get('location')!;
    const cbUrl = new URL(location);

    const cbRes = await request(app.getHttpServer())
      .post('/api/auth/oidc/callback.json')
      .send({ code: cbUrl.searchParams.get('code'), state: startRes.body.state });

    expect(cbRes.status).toBe(403);
    expect(cbRes.body.message).toMatch(/leistinoje SSO grupėje/i);
  });
});
