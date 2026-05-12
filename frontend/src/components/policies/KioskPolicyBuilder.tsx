import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FormField } from '@/components/ui/form-field';
import type {
  CreatePolicyRequest,
  PasswordQuality,
  Policy,
  PolicyApp,
  PolicyType,
  OsUpdateMode,
} from '@/types/policy';
import { listCatalogApps } from '@/api/policies';
import { useTenant } from '@/hooks/useTenant';

interface Props {
  initial?: Policy;
  onSubmit: (data: CreatePolicyRequest) => Promise<void> | void;
  submitting?: boolean;
}

function buildSchema(t: (k: string) => string) {
  return z
    .object({
      name: z.string().min(1, t('policies.builder.errors.nameRequired')),
      description: z.string().optional(),
      type: z.enum(['KIOSK', 'FULLY_MANAGED', 'WORK_PROFILE']),
      kioskAppPackage: z.string().optional(),
      apps: z.array(
        z.object({
          packageName: z.string().min(1),
          installType: z.enum([
            'FORCE_INSTALLED',
            'AVAILABLE',
            'BLOCKED',
            'REQUIRED_FOR_SETUP',
            'KIOSK',
          ]),
        }),
      ),
      restrictions: z.object({
        camera: z.boolean(),
        bluetooth: z.boolean(),
        usbDebugging: z.boolean(),
        screenCapture: z.boolean(),
        factoryReset: z.boolean(),
        installUnknownSources: z.boolean(),
        safeBoot: z.boolean(),
        addUser: z.boolean(),
        microphone: z.boolean(),
        location: z.boolean(),
      }),
      security: z.object({
        minPinLength: z.coerce.number().int().min(6).max(16),
        biometricsAllowed: z.boolean(),
        passwordQuality: z.enum(['NUMERIC', 'NUMERIC_COMPLEX', 'ALPHABETIC', 'ALPHANUMERIC', 'COMPLEX']),
      }),
      network: z.object({
        allowedWifiSsids: z.array(z.string().min(1)).default([]),
        vpnRequired: z.boolean().default(false),
        vpnPackage: z.string().optional(),
      }),
      updates: z.object({
        mode: z.enum(['AUTOMATIC', 'POSTPONE', 'WINDOWED']),
        windowStart: z.string().optional(),
        windowEnd: z.string().optional(),
      }),
    })
    .superRefine((data, ctx) => {
      if (data.type === 'KIOSK' && !data.kioskAppPackage) {
        ctx.addIssue({
          code: 'custom',
          path: ['kioskAppPackage'],
          message: t('policies.builder.errors.kioskAppRequired'),
        });
      }
      if (data.updates.mode === 'WINDOWED') {
        if (!data.updates.windowStart || !data.updates.windowEnd) {
          ctx.addIssue({
            code: 'custom',
            path: ['updates'],
            message: t('policies.builder.errors.windowMissing'),
          });
        }
      }
    });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

const DEFAULTS: FormValues = {
  name: '',
  description: '',
  type: 'KIOSK',
  kioskAppPackage: '',
  apps: [],
  restrictions: {
    camera: false,
    bluetooth: false,
    usbDebugging: false,
    screenCapture: false,
    factoryReset: false,
    installUnknownSources: false,
    safeBoot: false,
    addUser: false,
    microphone: false,
    location: false,
  },
  security: {
    minPinLength: 6,
    biometricsAllowed: true,
    passwordQuality: 'NUMERIC',
  },
  network: {
    allowedWifiSsids: [],
    vpnRequired: false,
    vpnPackage: '',
  },
  updates: {
    mode: 'WINDOWED',
    windowStart: '02:00',
    windowEnd: '05:00',
  },
};

// Build the AMAPI Policy JSON payload from form state. This matches the
// Google AMAPI schema fragments described in DECISIONS.md / ADR-018.
function toAmapiPolicy(v: FormValues) {
  const appPolicies = v.apps.map((a) => ({
    packageName: a.packageName,
    installType: a.installType,
  }));
  if (v.type === 'KIOSK' && v.kioskAppPackage) {
    const exists = appPolicies.some((a) => a.packageName === v.kioskAppPackage);
    if (!exists) {
      appPolicies.unshift({ packageName: v.kioskAppPackage, installType: 'KIOSK' });
    }
  }

  // AMAPI policy expresses prohibitions via *Disabled flags. Our UI booleans
  // are positive ("enabled=true" → feature is allowed), so we invert before
  // emitting.
  const policy: Record<string, unknown> = {
    applications: appPolicies,
  };

  policy.cameraDisabled = !v.restrictions.camera;
  policy.bluetoothDisabled = !v.restrictions.bluetooth;
  policy.adjustVolumeDisabled = false;
  policy.screenCaptureDisabled = !v.restrictions.screenCapture;
  policy.factoryResetDisabled = !v.restrictions.factoryReset;
  policy.installAppsDisabled = !v.restrictions.installUnknownSources;
  policy.safeBootDisabled = !v.restrictions.safeBoot;
  policy.addUserDisabled = !v.restrictions.addUser;
  policy.unmuteMicrophoneDisabled = !v.restrictions.microphone;
  policy.shareLocationDisabled = !v.restrictions.location;
  policy.developerSettings = v.restrictions.usbDebugging
    ? 'DEVELOPER_SETTINGS_ALLOWED'
    : 'DEVELOPER_SETTINGS_DISABLED';

  policy.passwordRequirements = {
    passwordQuality: v.security.passwordQuality,
    passwordMinimumLength: v.security.minPinLength,
  };

  if (v.network.allowedWifiSsids.length > 0) {
    policy.wifiConfigsLockdownEnabled = true;
    policy.openNetworkConfiguration = {
      NetworkConfigurations: v.network.allowedWifiSsids.map((ssid) => ({
        Name: ssid,
        Type: 'WiFi',
        WiFi: { SSID: ssid, Security: 'WPA-PSK' },
      })),
    };
  }

  policy.systemUpdate = {
    type: v.updates.mode,
    ...(v.updates.mode === 'WINDOWED' && {
      startMinutes: timeToMinutes(v.updates.windowStart),
      endMinutes: timeToMinutes(v.updates.windowEnd),
    }),
  };

  if (v.type === 'KIOSK' && v.kioskAppPackage) {
    policy.kioskCustomLauncherEnabled = true;
    policy.statusBarDisabled = true;
    policy.persistentPreferredActivities = [
      {
        receiverActivity: v.kioskAppPackage,
        actions: ['android.intent.action.MAIN'],
        categories: ['android.intent.category.HOME', 'android.intent.category.DEFAULT'],
      },
    ];
  }

  return policy;
}

function timeToMinutes(value: string | undefined): number {
  if (!value) return 0;
  const [h, m] = value.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function KioskPolicyBuilder({ initial, onSubmit, submitting }: Props) {
  const { t } = useTranslation();
  const { tenantSlug } = useTenant();
  const schema = useMemo(() => buildSchema(t), [t]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial
      ? {
          name: initial.name,
          description: initial.description ?? '',
          type: initial.type,
          kioskAppPackage: initial.kioskAppPackage ?? '',
          apps: initial.apps,
          restrictions: initial.restrictions,
          security: initial.security,
          network: initial.network,
          updates: initial.updates,
        }
      : DEFAULTS,
  });

  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'apps' });
  const [ssidDraft, setSsidDraft] = useState('');

  const values = form.watch();
  const [previewJson, setPreviewJson] = useState('');
  useEffect(() => {
    setPreviewJson(JSON.stringify(toAmapiPolicy(values), null, 2));
  }, [values]);

  // Mock + real both surface managed Google Play catalog via this endpoint.
  const { data: catalog } = useQuery({
    queryKey: ['catalog', tenantSlug],
    queryFn: () => listCatalogApps(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const submitHandler = form.handleSubmit(async (data) => {
    await onSubmit(data as CreatePolicyRequest);
  });

  const addSsid = () => {
    const v = ssidDraft.trim();
    if (!v) return;
    const current = form.getValues('network.allowedWifiSsids');
    form.setValue('network.allowedWifiSsids', [...current, v], { shouldDirty: true });
    setSsidDraft('');
  };

  const removeSsid = (idx: number) => {
    const current = form.getValues('network.allowedWifiSsids');
    form.setValue(
      'network.allowedWifiSsids',
      current.filter((_, i) => i !== idx),
      { shouldDirty: true },
    );
  };

  return (
    <form onSubmit={submitHandler} className="space-y-4">
      <Tabs defaultValue="general">
        <TabsList className="flex-wrap">
          <TabsTrigger value="general">{t('policies.builder.tabs.general')}</TabsTrigger>
          <TabsTrigger value="apps">{t('policies.builder.tabs.apps')}</TabsTrigger>
          <TabsTrigger value="restrictions">{t('policies.builder.tabs.restrictions')}</TabsTrigger>
          <TabsTrigger value="security">{t('policies.builder.tabs.security')}</TabsTrigger>
          <TabsTrigger value="network">{t('policies.builder.tabs.network')}</TabsTrigger>
          <TabsTrigger value="updates">{t('policies.builder.tabs.updates')}</TabsTrigger>
          <TabsTrigger value="preview">{t('policies.builder.tabs.preview')}</TabsTrigger>
        </TabsList>

        <TabsContent value="general">
          <Card>
            <CardContent className="grid gap-4 pt-6 md:grid-cols-2">
              <FormField
                label={t('policies.builder.general.name')}
                required
                htmlFor="policy-name"
                error={form.formState.errors.name?.message}
              >
                <Input
                  id="policy-name"
                  placeholder={t('policies.builder.general.namePlaceholder')}
                  {...form.register('name')}
                />
              </FormField>
              <FormField label={t('policies.builder.general.type')} htmlFor="policy-type">
                <Controller
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={(v) => field.onChange(v as PolicyType)}>
                      <SelectTrigger id="policy-type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="KIOSK">{t('policies.types.KIOSK')}</SelectItem>
                        <SelectItem value="FULLY_MANAGED">{t('policies.types.FULLY_MANAGED')}</SelectItem>
                        <SelectItem value="WORK_PROFILE">{t('policies.types.WORK_PROFILE')}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>

              <FormField
                label={t('policies.builder.general.description')}
                className="md:col-span-2"
                htmlFor="policy-description"
              >
                <Input id="policy-description" {...form.register('description')} />
              </FormField>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="apps">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('policies.builder.apps.title')}</CardTitle>
              <CardDescription>{t('policies.builder.apps.subtitle')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {form.watch('type') === 'KIOSK' && (
                <FormField
                  label={t('policies.builder.apps.kioskApp')}
                  required
                  error={form.formState.errors.kioskAppPackage?.message}
                >
                  <Controller
                    control={form.control}
                    name="kioskAppPackage"
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder={t('policies.builder.apps.package')} />
                        </SelectTrigger>
                        <SelectContent>
                          {(catalog ?? []).map((app) => (
                            <SelectItem key={app.packageName} value={app.packageName}>
                              {app.name} ({app.packageName})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </FormField>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">
                    {t('policies.builder.apps.additionalApps')}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => append({ packageName: '', installType: 'AVAILABLE' })}
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    {t('policies.builder.apps.addApp')}
                  </Button>
                </div>
                {fields.length === 0 && (
                  <p className="text-sm text-muted-foreground">{t('app.empty')}</p>
                )}
                {fields.map((f, idx) => (
                  <div key={f.id} className="grid grid-cols-12 items-end gap-2">
                    <div className="col-span-7">
                      <Controller
                        control={form.control}
                        name={`apps.${idx}.packageName`}
                        render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger>
                              <SelectValue placeholder={t('policies.builder.apps.package')} />
                            </SelectTrigger>
                            <SelectContent>
                              {(catalog ?? []).map((app) => (
                                <SelectItem key={app.packageName} value={app.packageName}>
                                  {app.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="col-span-4">
                      <Controller
                        control={form.control}
                        name={`apps.${idx}.installType`}
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={(v) => field.onChange(v as PolicyApp['installType'])}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(
                                ['FORCE_INSTALLED', 'AVAILABLE', 'BLOCKED', 'REQUIRED_FOR_SETUP', 'KIOSK'] as const
                              ).map((it) => (
                                <SelectItem key={it} value={it}>
                                  {t(`policies.builder.apps.installTypes.${it}`)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => remove(idx)}
                        aria-label={t('app.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="restrictions">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('policies.builder.restrictions.title')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              {(
                [
                  'camera',
                  'bluetooth',
                  'usbDebugging',
                  'screenCapture',
                  'factoryReset',
                  'installUnknownSources',
                  'safeBoot',
                  'addUser',
                  'microphone',
                  'location',
                ] as const
              ).map((key) => (
                <div key={key} className="flex items-center justify-between rounded-md border p-3">
                  <p className="text-sm font-medium">
                    {t(`policies.builder.restrictions.${key}`)}
                  </p>
                  <Controller
                    control={form.control}
                    name={`restrictions.${key}`}
                    render={({ field }) => (
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    )}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('policies.builder.security.title')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <FormField
                label={t('policies.builder.security.minPinLength')}
                hint={t('policies.builder.security.minPinLengthHint')}
              >
                <Input
                  type="range"
                  min={6}
                  max={16}
                  step={1}
                  {...form.register('security.minPinLength', { valueAsNumber: true })}
                />
                <p className="mt-1 text-xs">{form.watch('security.minPinLength')} digits</p>
              </FormField>

              <FormField label={t('policies.builder.security.passwordQuality')}>
                <Controller
                  control={form.control}
                  name="security.passwordQuality"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(v) => field.onChange(v as PasswordQuality)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(
                          ['NUMERIC', 'NUMERIC_COMPLEX', 'ALPHABETIC', 'ALPHANUMERIC', 'COMPLEX'] as const
                        ).map((q) => (
                          <SelectItem key={q} value={q}>
                            {t(`policies.builder.security.passwordQualities.${q}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </FormField>

              <div className="flex items-center justify-between rounded-md border p-3 md:col-span-2">
                <p className="text-sm font-medium">
                  {t('policies.builder.security.biometricsAllowed')}
                </p>
                <Controller
                  control={form.control}
                  name="security.biometricsAllowed"
                  render={({ field }) => (
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  )}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="network">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('policies.builder.network.title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField label={t('policies.builder.network.allowedWifi')}>
                <div className="flex gap-2">
                  <Input
                    value={ssidDraft}
                    placeholder={t('policies.builder.network.ssidPlaceholder')}
                    onChange={(e) => setSsidDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSsid();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={addSsid}>
                    {t('policies.builder.network.addSsid')}
                  </Button>
                </div>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {form.watch('network.allowedWifiSsids').map((ssid, idx) => (
                    <li
                      key={`${ssid}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted px-3 py-1 text-xs"
                    >
                      {ssid}
                      <button
                        type="button"
                        onClick={() => removeSsid(idx)}
                        className="text-muted-foreground hover:text-foreground"
                        aria-label={t('app.delete')}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </FormField>

              <div className="flex items-center justify-between rounded-md border p-3">
                <p className="text-sm font-medium">{t('policies.builder.network.vpnRequired')}</p>
                <Controller
                  control={form.control}
                  name="network.vpnRequired"
                  render={({ field }) => (
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  )}
                />
              </div>

              <FormField label={t('policies.builder.network.vpnPackage')}>
                <Input {...form.register('network.vpnPackage')} placeholder="com.example.vpn" />
              </FormField>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="updates">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('policies.builder.updates.title')}</CardTitle>
              <CardDescription>{t('policies.builder.updates.windowHint')}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3">
              <FormField label={t('policies.builder.updates.mode')} className="md:col-span-3">
                <Controller
                  control={form.control}
                  name="updates.mode"
                  render={({ field }) => (
                    <div className="flex gap-3">
                      {(['AUTOMATIC', 'POSTPONE', 'WINDOWED'] as const).map((m) => (
                        <label
                          key={m}
                          className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm"
                        >
                          <input
                            type="radio"
                            name="update-mode"
                            value={m}
                            checked={field.value === m}
                            onChange={() => field.onChange(m as OsUpdateMode)}
                          />
                          {t(`policies.builder.updates.modes.${m}`)}
                        </label>
                      ))}
                    </div>
                  )}
                />
              </FormField>

              {form.watch('updates.mode') === 'WINDOWED' && (
                <>
                  <FormField label={t('policies.builder.updates.windowStart')}>
                    <Input type="time" {...form.register('updates.windowStart')} />
                  </FormField>
                  <FormField label={t('policies.builder.updates.windowEnd')}>
                    <Input type="time" {...form.register('updates.windowEnd')} />
                  </FormField>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preview">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('policies.builder.preview.title')}</CardTitle>
              <CardDescription>{t('policies.builder.preview.subtitle')}</CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="max-h-[480px] overflow-auto rounded-md bg-muted p-3 text-xs">
                {previewJson}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? t('app.loading') : t('app.save')}
        </Button>
      </div>
    </form>
  );
}
