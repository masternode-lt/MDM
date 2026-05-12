/* eslint-disable no-console */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { TenantsService } from '../modules/tenants/tenants.service';
import { UsersService } from '../modules/users/users.service';
import { PoliciesService } from '../modules/policies/policies.service';
import { AppsService } from '../modules/apps/apps.service';

/**
 * Seed script'as — sukuria demo tenant'ą "lkt-test" su demo admin
 * ir keliais default'iniais resource'ais. Naudojamas dev/staging
 * aplinkoms; production'e neturėtų būti paleidžiamas.
 */
async function seed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const tenants = app.get(TenantsService);
    const users = app.get(UsersService);
    const policies = app.get(PoliciesService);
    const apps = app.get(AppsService);

    const slug = 'lkt-test';
    let tenant;
    try {
      tenant = await tenants.findBySlug(slug);
      console.log(`[seed] Tenant'as ${slug} jau egzistuoja`);
    } catch {
      tenant = await tenants.create({
        slug,
        name: 'LKT testas',
        description: 'Demo tenant\'as Lietuvos kalėjimų tarnybai',
      });
      console.log(`[seed] Sukurtas tenant'as ${slug}`);
    }

    try {
      const admin = await users.createTenantUser(slug, {
        email: 'admin@lkt-test.local',
        fullName: 'Demo tenant administratorius',
        role: 'TENANT_ADMIN',
        password: 'DemoP@ssword2026!#',
      });
      console.log(`[seed] Sukurtas TENANT_ADMIN ${admin.email}`);
    } catch (err) {
      console.log('[seed] TENANT_ADMIN jau egzistuoja');
    }

    try {
      const policy = await policies.create(
        {
          name: 'Kiosk — Chrome',
          description: 'Numatytoji kiosk politika su Chrome naršykle',
          kioskMode: true,
          kioskApp: 'com.android.chrome',
          allowedApps: [
            {
              packageName: 'com.android.chrome',
              installType: 'FORCE_INSTALLED',
              defaultPermissionPolicy: 'GRANT',
            },
          ],
          blockedFeatures: {
            cameraDisabled: true,
            microphoneAccess: 'MICROPHONE_ACCESS_DISABLED',
            bluetoothDisabled: true,
            factoryResetDisabled: true,
            screenCaptureDisabled: true,
            installUnknownSourcesAllowed: false,
            addUserDisabled: true,
            locationMode: 'OFF',
          },
          passwordPolicy: { minLength: 6, quality: 'NUMERIC_COMPLEX' },
          updatePolicy: { type: 'WINDOWED', startMinutes: 120, endMinutes: 300 },
        },
        '00000000-0000-0000-0000-000000000000',
      );
      console.log(`[seed] Sukurta politika ${policy.name} (v${policy.version})`);
    } catch (err) {
      console.log(`[seed] Politika praleista: ${(err as Error).message}`);
    }

    try {
      await apps.create({
        packageName: 'com.android.chrome',
        displayName: 'Google Chrome',
        installType: 'FORCE_INSTALLED',
        defaultPermissionPolicy: 'GRANT',
      });
      console.log('[seed] App catalog: Chrome');
    } catch (err) {
      console.log(`[seed] App catalog: ${(err as Error).message}`);
    }

    console.log('[seed] Baigta');
  } finally {
    await app.close();
  }
}

seed().catch((err) => {
  console.error('Seed nepavyko:', err);
  process.exit(1);
});
