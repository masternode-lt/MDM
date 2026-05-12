import { Injectable } from '@nestjs/common';
import { Policy } from './entities/policy.entity';
import { PolicyValidatorService } from './policy-validator.service';

/**
 * Konvertuoja abstraktų `Policy` entitetą į validų Google AMAPI
 * Policy JSON dokumentą (ADR-018). Po konvertavimo — validuoja per
 * AJV schemą.
 *
 * Pavyzdys (kiosk Chrome'as):
 * ```json
 * {
 *   "applications": [{ "packageName": "com.android.chrome", "installType": "FORCE_INSTALLED", "defaultPermissionPolicy": "GRANT" }],
 *   "kioskCustomization": { "powerButtonActions": "POWER_BUTTON_AVAILABLE", "systemNavigation": "NAVIGATION_DISABLED", "statusBar": "NOTIFICATIONS_AND_SYSTEM_INFO_DISABLED" },
 *   "persistentPreferredActivities": [{ "receiverActivity": "com.android.chrome/com.google.android.apps.chrome.Main", "actions": ["android.intent.action.MAIN"], "categories": ["android.intent.category.HOME", "android.intent.category.DEFAULT"] }]
 * }
 * ```
 */
@Injectable()
export class PolicyBuilderService {
  constructor(private readonly validator: PolicyValidatorService) {}

  build(policy: Policy): Record<string, unknown> {
    const applications: Array<Record<string, unknown>> = (policy.allowedApps ?? []).map((app) => ({
      packageName: app.packageName,
      installType: this.normalizeInstallType(app.installType),
      defaultPermissionPolicy: app.defaultPermissionPolicy ?? 'PROMPT',
    }));

    const amapi: Record<string, unknown> = {
      applications,
      ...this.buildBlockedFeatures(policy),
      ...this.buildPasswordRequirements(policy),
      ...this.buildSystemUpdate(policy),
    };

    if (policy.kioskMode && policy.kioskApp) {
      // Užtikrinam, kad kiosk app'as yra force-installed kaip KIOSK / lock task allowed
      const existing = applications.find((a) => a.packageName === policy.kioskApp);
      if (!existing) {
        applications.push({
          packageName: policy.kioskApp,
          installType: 'FORCE_INSTALLED',
          defaultPermissionPolicy: 'GRANT',
          lockTaskAllowed: true,
        });
      } else {
        existing.installType = 'FORCE_INSTALLED';
        existing.lockTaskAllowed = true;
      }

      amapi.kioskCustomization = {
        powerButtonActions: 'POWER_BUTTON_AVAILABLE',
        systemErrorWarnings: 'ERROR_AND_WARNINGS_MUTED',
        systemNavigation: 'NAVIGATION_DISABLED',
        statusBar: 'NOTIFICATIONS_AND_SYSTEM_INFO_DISABLED',
        deviceSettings: 'SETTINGS_ACCESS_BLOCKED',
      };

      amapi.persistentPreferredActivities = [
        {
          receiverActivity: `${policy.kioskApp}/com.google.android.apps.chrome.Main`,
          actions: ['android.intent.action.MAIN'],
          categories: [
            'android.intent.category.HOME',
            'android.intent.category.DEFAULT',
          ],
        },
      ];
    }

    if (policy.networkPolicy?.allowedWifiSsids?.length) {
      amapi.wifiConfigDisabled = true;
      // Faktinis Wi-Fi config'as paduodamas per `openNetworkConfiguration`
      // (ChromeOS-style ONC) — palieka FOLLOWUP'ui detaliai sumodeliuoti.
      amapi.openNetworkConfiguration = {
        NetworkConfigurations: policy.networkPolicy.allowedWifiSsids.map((ssid) => ({
          Type: 'WiFi',
          Name: ssid,
          WiFi: { SSID: ssid, Security: 'WPA-PSK' },
        })),
      };
    }

    if (policy.networkPolicy?.vpnAlwaysOn) {
      amapi.alwaysOnVpnPackage = {
        packageName: policy.networkPolicy.vpnAlwaysOn,
        lockdownEnabled: true,
      };
    }

    this.validator.validate(amapi);
    return amapi;
  }

  private buildBlockedFeatures(policy: Policy): Record<string, unknown> {
    const bf = policy.blockedFeatures ?? {};
    return {
      cameraDisabled: bf.cameraDisabled ?? true,
      microphoneAccess: bf.microphoneAccess ?? 'MICROPHONE_ACCESS_DISABLED',
      bluetoothDisabled: bf.bluetoothDisabled ?? true,
      usbDataAccessDisabled: bf.usbDataAccessDisabled ?? true,
      factoryResetDisabled: bf.factoryResetDisabled ?? true,
      safeBootDisabled: bf.safeBootDisabled ?? true,
      screenCaptureDisabled: bf.screenCaptureDisabled ?? true,
      installUnknownSourcesAllowed: bf.installUnknownSourcesAllowed ?? false,
      addUserDisabled: bf.addUserDisabled ?? true,
      adjustVolumeDisabled: false,
      locationMode: bf.locationMode ?? 'OFF',
    };
  }

  private buildPasswordRequirements(policy: Policy): Record<string, unknown> {
    const pp = policy.passwordPolicy ?? {};
    return {
      passwordRequirements: {
        passwordMinimumLength: pp.minLength ?? 6,
        passwordQuality: pp.quality ?? 'NUMERIC_COMPLEX',
      },
    };
  }

  private buildSystemUpdate(policy: Policy): Record<string, unknown> {
    const up = policy.updatePolicy ?? {};
    return {
      systemUpdate: {
        type: up.type ?? 'WINDOWED',
        startMinutes: up.startMinutes ?? 120, // 02:00
        endMinutes: up.endMinutes ?? 300, // 05:00
      },
    };
  }

  private normalizeInstallType(t: string): string {
    // MDM entity → Google enum (jau atitinka, bet palikta jei plėsis)
    return t;
  }
}
