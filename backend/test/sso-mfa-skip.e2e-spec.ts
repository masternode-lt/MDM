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
 * Patikrina, kad jei Entra ID `amr` claim'as turi 'mfa' arba 'mfacert',
 * MDM access tokenas jau gaunamas su mfaVerified=true — TOTP papildomai
 * nereikalingas.
 */
describe('SSO MFA skip — amr=mfa claim (e2e)', () => {
  let app: INestApplication;
  let mock: MockOidcServerHandle;
  let ds: DataSource;
  let oidc: OidcService;

  const CLIENT_ID = 'mdm-mfa-test';
  const CLIENT_SECRET = 'mdm-mfa-secret';
  const REDIRECT_URI = 'http://localhost:3000/api/auth/oidc/callback';
  const ALLOWED_GROUP = '22222222-2222-2222-2222-222222222222';
  const TENANT_SLUG = process.env.TEST_TENANT_SLUG ?? 'lkt-test';

  beforeAll(async () => {
    mock = await startMockOidcServer({
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      tenantId: 'mock-entra',
    });

    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(buildValidationPipe());
    app.setGlobalPrefix('api', { exclude: ['healthz', 'readyz'] });
    await app.init();

    ds = app.get(DataSource);
    oidc = app.get(OidcService);
    const enc = app.get(EncryptionService);

    await ds
      .getRepository(SsoConfig)
      .createQueryBuilder()
      .update()
      .set({
        mode: 'enabled',
        tenantId: 'mock-entra',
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

    await ds.getRepository(SsoGroupMapping).save({
      entraGroupId: ALLOWED_GROUP,
      tenantSlug: TENANT_SLUG,
      mdmRole: 'TENANT_OPERATOR',
    });

    oidc._testClearMetadataCache();
  });

  afterAll(async () => {
    await mock?.stop();
    await app?.close();
  });

  it('amr=[pwd,mfa] → access token mfaVerified=true', async () => {
    const startRes = await request(app.getHttpServer())
      .get('/api/auth/oidc/start.json')
      .expect(200);

    mock.queueLogin({
      email: 'mfa-user@lkt.local',
      groups: [ALLOWED_GROUP],
      amr: ['pwd', 'mfa'],
    });

    const authUrl = new URL(startRes.body.url);
    const authRes = await fetch(authUrl.toString(), { redirect: 'manual' });
    const location = authRes.headers.get('location')!;
    const cbUrl = new URL(location);

    const cbRes = await request(app.getHttpServer())
      .post('/api/auth/oidc/callback.json')
      .send({ code: cbUrl.searchParams.get('code'), state: startRes.body.state })
      .expect(200);

    const accessToken = cbRes.body.accessToken;
    const payload = decodeJwtPayload(accessToken);
    expect(payload.mfaVerified).toBe(true);
    expect(payload.authMethod).toBe('sso');
  });

  it('amr=[pwd] (be MFA) → access token mfaVerified=false', async () => {
    const startRes = await request(app.getHttpServer())
      .get('/api/auth/oidc/start.json')
      .expect(200);

    mock.queueLogin({
      email: 'pwd-only@lkt.local',
      groups: [ALLOWED_GROUP],
      amr: ['pwd'],
    });

    const authUrl = new URL(startRes.body.url);
    const authRes = await fetch(authUrl.toString(), { redirect: 'manual' });
    const location = authRes.headers.get('location')!;
    const cbUrl = new URL(location);

    const cbRes = await request(app.getHttpServer())
      .post('/api/auth/oidc/callback.json')
      .send({ code: cbUrl.searchParams.get('code'), state: startRes.body.state })
      .expect(200);

    const payload = decodeJwtPayload(cbRes.body.accessToken);
    expect(payload.mfaVerified).toBe(false);
  });
});

function decodeJwtPayload(token: string): any {
  const parts = token.split('.');
  return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
}
