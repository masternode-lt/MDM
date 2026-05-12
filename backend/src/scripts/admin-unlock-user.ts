/* eslint-disable no-console */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DataSource } from 'typeorm';

/**
 * Admin CLI: atrakina užrakintą vartotoją (nulina failed counter'į +
 * išvalo `locked_until`).
 *
 * Naudojimas:
 *   node dist/scripts/admin-unlock-user.js <email>
 */
async function run(): Promise<void> {
  const [, , email] = process.argv;
  if (!email) {
    console.error('Naudojimas: admin-unlock-user <email>');
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn', 'log'] });
  try {
    const ds = app.get(DataSource);
    const platform = await ds.query(
      `UPDATE public.platform_users SET failed_login_count=0, locked_until=NULL WHERE email=$1 RETURNING id`,
      [email],
    );
    const tenant = await ds.query(
      `UPDATE public.platform_users_in_tenant SET failed_login_count=0, locked_until=NULL WHERE email=$1 RETURNING id`,
      [email],
    );
    const total = (platform?.length ?? 0) + (tenant?.length ?? 0);
    console.log(`Atrakinta ${total} vartotojui (-ams): ${email}`);
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  console.error('Unlock-user nepavyko:', err);
  process.exit(1);
});
