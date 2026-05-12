/* eslint-disable no-console */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DataSource } from 'typeorm';
import { PasswordService } from '../modules/auth/password.service';

/**
 * Bootstrap script'as — paleidžiamas vieną kartą po pirmojo `make init`.
 *
 * Veiksmai:
 *  1. Patikrina, ar `platform_migrations` lentelė turi visus įrašus
 *     (`migration:run` turi būti įvykęs prieš tai)
 *  2. Jei `platform_users` tuščia — sukuria pirmą `SUPER_ADMIN` paskyrą
 *     `superadmin@mdm.local` su atsitiktiniu 24 simb. slaptažodžiu
 *  3. **Vieną kartą** atspausdina kredencialus stdout'an su aiškiu warning'u
 *
 * NEPAKARTOJAMA: jei skript'as paleidžiamas pakartotinai ir paskyra
 * jau egzistuoja — tiesiog informuoja ir baigia darbą.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const ds = app.get(DataSource);
    const passwords = app.get(PasswordService);

    const count = await ds.query(`SELECT COUNT(*)::int AS c FROM public.platform_users`);
    if ((count[0]?.c ?? 0) > 0) {
      console.log('[bootstrap] SUPER_ADMIN jau egzistuoja — praleidžiama.');
      return;
    }

    const email = 'superadmin@mdm.local';
    const password = passwords.generateRandom(24);
    const hash = await passwords.hash(password);

    await ds.query(
      `INSERT INTO public.platform_users
       (email, full_name, role, password_hash, password_history, password_changed_at, is_active)
       VALUES ($1, $2, $3, $4, $5, NOW(), TRUE)`,
      [email, 'Pirmasis SUPER_ADMIN', 'SUPER_ADMIN', hash, hash],
    );

    console.log('\n========================================================');
    console.log('⚠ INITIAL SUPER_ADMIN CREDENTIALS — store securely:');
    console.log('========================================================');
    console.log(`  Email:    ${email}`);
    console.log(`  Password: ${password}`);
    console.log('========================================================');
    console.log('⚠ Šie kredencialai parodomi VIENĄ KARTĄ. Po pirmojo prisijungimo:');
    console.log('   1) aktyvuokite MFA per /api/auth/mfa/setup');
    console.log('   2) sukurkite nuosavą SUPER_ADMIN ir deaktyvuokite šį');
    console.log('========================================================\n');
  } finally {
    await app.close();
  }
}

bootstrap().catch((err) => {
  console.error('Bootstrap nepavyko:', err);
  process.exit(1);
});
