import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Lock, RotateCcw, Trash2, KeyRound, ArrowLeft } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { useTenant } from '@/hooks/useTenant';
import { usePermissions } from '@/hooks/usePermissions';
import { getDevice } from '@/api/devices';
import { formatBytes, formatDateTime, formatPercent } from '@/lib/formats';
import type { DeviceCommandType } from '@/types/device';
import { DeviceCommandDialog } from './DeviceCommandDialog';

export function DeviceDetail() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { tenantSlug } = useTenant();
  const { deviceId } = useParams<{ deviceId: string }>();
  const perms = usePermissions();

  const { data: device, isLoading, isError } = useQuery({
    queryKey: ['device', tenantSlug, deviceId],
    queryFn: () => getDevice(tenantSlug!, deviceId!),
    enabled: !!tenantSlug && !!deviceId,
  });

  const [pendingCommand, setPendingCommand] = useState<DeviceCommandType | null>(null);

  if (isLoading) return <p className="text-sm text-muted-foreground">{t('app.loading')}</p>;
  if (isError || !device) return <p className="text-sm text-destructive">{t('errors.notFound')}</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label={t('app.back')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold">{device.name}</h1>
          <p className="text-sm text-muted-foreground">
            {device.manufacturer} {device.model}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Badge variant={device.status === 'ACTIVE' ? 'success' : 'secondary'}>
            {t(`devices.status.${device.status.toLowerCase()}`)}
          </Badge>
          <Badge
            variant={
              device.compliance === 'COMPLIANT'
                ? 'success'
                : device.compliance === 'NON_COMPLIANT'
                  ? 'destructive'
                  : 'secondary'
            }
          >
            {t(
              `devices.compliance.${
                device.compliance === 'COMPLIANT'
                  ? 'compliant'
                  : device.compliance === 'NON_COMPLIANT'
                    ? 'nonCompliant'
                    : 'unknown'
              }`,
            )}
          </Badge>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">{t('devices.detail.tabs.overview')}</TabsTrigger>
          <TabsTrigger value="policy">{t('devices.detail.tabs.policy')}</TabsTrigger>
          <TabsTrigger value="actions">{t('devices.detail.tabs.actions')}</TabsTrigger>
          <TabsTrigger value="audit">{t('devices.detail.tabs.audit')}</TabsTrigger>
          <TabsTrigger value="diagnostics">{t('devices.detail.tabs.diagnostics')}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('devices.detail.overview.hardware')}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <Field label={t('devices.detail.overview.manufacturer')} value={device.manufacturer} />
                <Field label={t('devices.detail.overview.model')} value={device.model} />
                <Field label={t('devices.detail.overview.imei')} value={device.imei} mono />
                <Field label={t('devices.detail.overview.serial')} value={device.serial} mono />
                <Field
                  label={t('devices.detail.overview.battery')}
                  value={device.battery !== undefined ? formatPercent(device.battery, i18n.language) : undefined}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('devices.detail.overview.software')}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <Field label={t('devices.detail.overview.osVersion')} value={device.osVersion} />
                <Field label={t('devices.detail.overview.patchLevel')} value={device.securityPatchLevel} />
                <Field
                  label={t('devices.detail.overview.lastSync')}
                  value={device.lastSyncAt ? formatDateTime(device.lastSyncAt, i18n.language) : undefined}
                />
                <Field
                  label={t('devices.detail.overview.enrolledAt')}
                  value={formatDateTime(device.enrolledAt, i18n.language)}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('devices.detail.overview.network')}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <Field label={t('devices.detail.overview.wifiSsid')} value={device.wifiSsid} />
                <Field label={t('devices.detail.overview.ipAddress')} value={device.ipAddress} mono />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t('devices.detail.overview.storage')}</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <Field
                  label={t('devices.detail.overview.totalStorage')}
                  value={device.totalStorage !== undefined ? formatBytes(device.totalStorage, i18n.language) : undefined}
                />
                <Field
                  label={t('devices.detail.overview.freeStorage')}
                  value={device.freeStorage !== undefined ? formatBytes(device.freeStorage, i18n.language) : undefined}
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="policy">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('devices.detail.policy.applied')}</CardTitle>
              <CardDescription>{device.policyName ?? '—'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Field label={t('devices.detail.policy.applyStatus')} value={device.policyApplyStatus} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="actions">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('devices.commands.title')}</CardTitle>
              <CardDescription>{t('devices.commands.subtitle')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {perms.canIssueLockCommand && (
                <Button variant="outline" onClick={() => setPendingCommand('LOCK')}>
                  <Lock className="mr-2 h-4 w-4" />
                  {t('devices.commands.LOCK')}
                </Button>
              )}
              {perms.canIssueRebootCommand && (
                <Button variant="outline" onClick={() => setPendingCommand('REBOOT')}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  {t('devices.commands.REBOOT')}
                </Button>
              )}
              {perms.canIssueResetPasswordCommand && (
                <Button variant="outline" onClick={() => setPendingCommand('RESET_PASSWORD')}>
                  <KeyRound className="mr-2 h-4 w-4" />
                  {t('devices.commands.RESET_PASSWORD')}
                </Button>
              )}
              {perms.canIssueWipeCommand && (
                <Button variant="destructive" onClick={() => setPendingCommand('WIPE')}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  {t('devices.commands.WIPE')}
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardContent className="py-6 text-sm text-muted-foreground">
              {t('audit.subtitle')}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="diagnostics">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('devices.detail.diagnostics.title')}</CardTitle>
              <CardDescription>{t('devices.detail.diagnostics.logsHint')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button variant="outline" disabled>
                {t('devices.detail.diagnostics.requestLogs')}
              </Button>
              <Button variant="outline" disabled>
                {t('devices.detail.diagnostics.requestBugreport')}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <DeviceCommandDialog
        open={!!pendingCommand}
        command={pendingCommand}
        deviceId={device.id}
        onClose={() => setPendingCommand(null)}
      />
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value?: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={mono ? 'font-mono text-xs' : ''}>{value ?? '—'}</p>
    </div>
  );
}
