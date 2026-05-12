import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Smartphone, Shield, Users, ClipboardList, QrCode } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/stores/auth.store';
import { useTenant } from '@/hooks/useTenant';
import { listDevices } from '@/api/devices';
import { listPolicies } from '@/api/policies';
import { listUsers } from '@/api/users';

export default function DashboardPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { tenantSlug } = useTenant();

  const devicesQ = useQuery({
    queryKey: ['devices', tenantSlug],
    queryFn: () => listDevices(tenantSlug!),
    enabled: !!tenantSlug,
  });
  const policiesQ = useQuery({
    queryKey: ['policies', tenantSlug],
    queryFn: () => listPolicies(tenantSlug!),
    enabled: !!tenantSlug,
  });
  const usersQ = useQuery({
    queryKey: ['users', tenantSlug],
    queryFn: () => listUsers(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const devices = devicesQ.data ?? [];
  const policies = policiesQ.data ?? [];
  const users = usersQ.data ?? [];

  const online = devices.filter((d) => d.status === 'ACTIVE').length;
  const offline = devices.filter((d) => d.status !== 'ACTIVE').length;
  const nonCompliant = devices.filter((d) => d.compliance === 'NON_COMPLIANT').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{t('dashboard.title')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('dashboard.welcome', { name: user?.firstName || user?.email })}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Smartphone} label={t('dashboard.stats.devices')} value={devices.length} />
        <StatCard icon={Smartphone} label={t('dashboard.stats.online')} value={online} />
        <StatCard icon={Smartphone} label={t('dashboard.stats.offline')} value={offline} />
        <StatCard
          icon={ClipboardList}
          label={t('dashboard.stats.nonCompliant')}
          value={nonCompliant}
          tone="destructive"
        />
        <StatCard icon={Shield} label={t('dashboard.stats.policies')} value={policies.length} />
        <StatCard icon={Users} label={t('dashboard.stats.users')} value={users.length} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('dashboard.quickActions')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to={`/t/${tenantSlug}/policies/new`}>
              <Shield className="mr-2 h-4 w-4" />
              {t('dashboard.createPolicy')}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/t/${tenantSlug}/enrollment`}>
              <QrCode className="mr-2 h-4 w-4" />
              {t('dashboard.enrollDevice')}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/t/${tenantSlug}/audit`}>
              <ClipboardList className="mr-2 h-4 w-4" />
              {t('dashboard.viewAudit')}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

interface StatProps {
  icon: typeof Smartphone;
  label: string;
  value: number;
  tone?: 'default' | 'destructive';
}

function StatCard({ icon: Icon, label, value, tone = 'default' }: StatProps) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-md ${
            tone === 'destructive' ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
