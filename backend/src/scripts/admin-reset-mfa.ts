/* eslint-disable no-console */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DataSource } from 'typeorm';

/**
 * Adminstratoriaus CLI: išvalo vartotojo MFA secret'ą, kad vartotojas
 * galėtų iš naujo aktyvuoti MFA. Naudojama kai vartotojas pamiršo
 * autentifikatoriaus prieigą.
 *
 * Naudojimas:
 *   node dist/scripts/admin-reset-mfa.js <email>
 */
async function run(): Promise<void> {
  const [, , email] = process.argv;
  if (!email) {
    console.error('Naudojimas: admin-reset-mfa <email>');
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  try {
    const ds = app.get(DataSource);
    const platform = await ds.query(
      `UPDATE public.platform_users SET mfa_secret=NULL, mfa_pending_activation=FALSE WHERE email=$1 RETURNING id`,
      [email],
    );
    const tenant = await ds.query(
      `UPDATE public.platform_users_in_tenant SET mfa_secret=NULL, mfa_pending_activation=FALSE WHERE email=$1 RETURNING id`,
      [email],
    );
    const total = (platform?.length ?? 0) + (tenant?.length ?? 0);
    console.log(`MFA atstatyta ${total} vartotojui (-ams): ${email}`);
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  console.error('Reset-MFA nepavyko:', err);
  process.exit(1);
});
