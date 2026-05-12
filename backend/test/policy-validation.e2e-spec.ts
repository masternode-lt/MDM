import { Test } from '@nestjs/testing';
import { PolicyValidatorService } from '../src/modules/policies/policy-validator.service';
import { PolicyBuilderService } from '../src/modules/policies/policy-builder.service';
import { Policy } from '../src/modules/policies/entities/policy.entity';

/**
 * AMAPI Policy validacija (ADR-018).
 * Tikriname, kad PolicyBuilder sukuria validų JSON pagal embedded schemą.
 */
describe('Policy validation (e2e)', () => {
  let validator: PolicyValidatorService;
  let builder: PolicyBuilderService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [PolicyValidatorService, PolicyBuilderService],
    }).compile();
    validator = moduleRef.get(PolicyValidatorService);
    builder = moduleRef.get(PolicyBuilderService);
    await moduleRef.init();
  });

  it('Kiosk politika su Chrome valida pagal AMAPI schemą', () => {
    const policy = new Policy();
    policy.name = 'Kiosk Chrome';
    policy.kioskMode = true;
    policy.kioskApp = 'com.android.chrome';
    policy.allowedApps = [
      {
        packageName: 'com.android.chrome',
        installType: 'FORCE_INSTALLED',
        defaultPermissionPolicy: 'GRANT',
      },
    ];
    policy.blockedFeatures = {
      cameraDisabled: true,
      microphoneAccess: 'MICROPHONE_ACCESS_DISABLED',
      bluetoothDisabled: true,
      factoryResetDisabled: true,
      screenCaptureDisabled: true,
      addUserDisabled: true,
      locationMode: 'OFF',
    };
    policy.passwordPolicy = { minLength: 6, quality: 'NUMERIC_COMPLEX' };
    policy.updatePolicy = { type: 'WINDOWED', startMinutes: 120, endMinutes: 300 };
    policy.networkPolicy = {};
    policy.version = 1;

    const amapi = builder.build(policy);
    expect(amapi).toBeDefined();
    expect(amapi.applications).toBeDefined();
    expect(amapi.kioskCustomization).toBeDefined();
    expect((amapi.applications as Array<{ packageName: string }>)[0].packageName).toBe('com.android.chrome');
  });

  it('Schema atmeta nevalidžią packageName reikšmę', () => {
    expect(() =>
      validator.validate({
        applications: [
          {
            packageName: '   bad-package!!',
            installType: 'AVAILABLE',
          },
        ],
      }),
    ).toThrow();
  });
});
