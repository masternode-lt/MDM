import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { QrCode } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { Badge } from '@/components/ui/badge';
import { EnrollmentQrDialog } from '@/components/devices/EnrollmentQrDialog';
import { listPolicies } from '@/api/policies';
import { useTenant } from '@/hooks/useTenant';
import { usePermissions } from '@/hooks/usePermissions';

export default function EnrollmentPage() {
  const { t } = useTranslation();
  const { tenantSlug } = useTenant();
  const perms = usePermissions();

  const { data: policies } = useQuery({
    queryKey: ['policies', tenantSlug],
    queryFn: () => listPolicies(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const [policyId, setPolicyId] = useState<string | undefined>(undefined);
  const [ttlMinutes, setTtlMinutes] = useState(60);
  const [oneTime, setOneTime] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('enrollment.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('enrollment.subtitle')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('enrollment.qr.dialogTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <FormField label={t('enrollment.qr.policy')}>
            <Select value={policyId} onValueChange={setPolicyId}>
              <SelectTrigger>
                <SelectValue placeholder={t('enrollment.qr.policy')} />
              </SelectTrigger>
              <SelectContent>
                {(policies ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label={t('enrollment.qr.ttl')}>
            <Input
              type="number"
              min={5}
              max={1440}
              value={ttlMinutes}
              onChange={(e) => setTtlMinutes(Number(e.target.value) || 60)}
            />
          </FormField>

          <div className="flex items-center justify-between rounded-md border p-3">
            <p className="text-sm font-medium">{t('enrollment.qr.oneTime')}</p>
            <Switch checked={oneTime} onCheckedChange={setOneTime} />
          </div>

          <div className="md:col-span-3">
            <Button onClick={() => setOpen(true)} disabled={!perms.canManageEnrollment}>
              <QrCode className="mr-2 h-4 w-4" />
              {t('enrollment.qr.generate')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('enrollment.bulk.title')}</CardTitle>
          <CardDescription>{t('enrollment.bulk.subtitle')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" disabled>
            {t('enrollment.bulk.template')}
          </Button>
          <Button disabled>{t('enrollment.bulk.upload')}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('enrollment.zeroTouch.title')}</CardTitle>
          <CardDescription>{t('enrollment.zeroTouch.subtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between rounded-md border p-3">
            <span>{t('enrollment.zeroTouch.status')}</span>
            <Badge variant="secondary">{t('enrollment.zeroTouch.notConfigured')}</Badge>
          </div>
        </CardContent>
      </Card>

      <EnrollmentQrDialog
        open={open}
        policyId={policyId}
        ttlMinutes={ttlMinutes}
        oneTime={oneTime}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}
