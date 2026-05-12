import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Building2, Smartphone, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { platformStats } from '@/api/tenants';

export default function PlatformDashboardPage() {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({ queryKey: ['platform-stats'], queryFn: platformStats });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('platformDashboard.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('platformDashboard.subtitle')}</p>
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
      {data && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Building2} label={t('platformDashboard.totalTenants')} value={data.totalTenants} />
          <Stat icon={Building2} label={t('platformDashboard.activeTenants')} value={data.activeTenants} />
          <Stat icon={Smartphone} label={t('platformDashboard.totalDevices')} value={data.totalDevices} />
          <Stat icon={Users} label={t('platformDashboard.totalUsers')} value={data.totalUsers} />
        </div>
      )}
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: number;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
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
