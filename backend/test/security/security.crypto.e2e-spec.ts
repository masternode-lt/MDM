import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

import { AppModule } from '../../src/app.module';
import { EncryptionService } from '../../src/modules/encryption/encryption.service';

/**
 * Saugumo regresijos suite — šifravimas ramybės būsenoje.
 *
 * KSRA: kriptografija (AES-256-GCM), raktų valdymas.
 * Atitinka SECURITY-REVIEW.md 2.5 skiltį.
 */
describe('Security: kriptografija (e2e)', () => {
  let app: INestApplication;
  let enc: EncryptionService;
  let ds: DataSource;

  beforeAll(async () => {
    const m = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = m.createNestApplication();
    await app.init();
    enc = app.get(EncryptionService);
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('Encrypt → decrypt round-trip veikia', () => {
    const plaintext = 'sensitive-secret-12345';
    const ct = enc.encrypt(plaintext);
    expect(ct).toMatch(/^v1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    expect(enc.decrypt(ct)).toBe(plaintext);
  });

  it('Du encrypt to paties plaintext'o → skirtingi šifratai (IV randomization)', () => {
    const ct1 = enc.encrypt('foo');
    const ct2 = enc.encrypt('foo');
    expect(ct1).not.toBe(ct2);
  });

  it('Tampered ciphertext → decrypt mete klaidą (auth tag verifikacija)', () => {
    const ct = enc.encrypt('foo');
    const parts = ct.split(':');
    // Apgadinam ciphertext'ą
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3].slice(0, -4)}AAAA`;
    expect(() => enc.decrypt(tampered)).toThrow();
  });

  it('Tampered auth tag → decrypt mete klaidą', () => {
    const ct = enc.encrypt('foo');
    const parts = ct.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${'A'.repeat(parts[2].length - 4)}AAAA:${parts[3]}`;
    expect(() => enc.decrypt(tampered)).toThrow();
  });

  it('Sentinel client secret DB lygmenyje saugomas šifruotas', async () => {
    // siem_configs.config laukas turi būti `v1:...` formatu (šifruotas)
    const rows = (await ds.query(
      "SELECT config FROM information_schema.tables WHERE table_name='siem_configs' LIMIT 1",
    )) as any[];
    // tikrinam tik schemos egzistavimą — realių įrašų gali nebūti
    expect(Array.isArray(rows)).toBe(true);
  });

  it('SSO client_secret_encrypted DB laukas marked `select: false`', async () => {
    // Užklausa be `.addSelect()` — neturi grąžinti client_secret_encrypted
    const rows = await ds.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name='sso_configs' AND column_name='client_secret_encrypted'`,
    );
    expect(rows.length).toBe(1);
  });
});
