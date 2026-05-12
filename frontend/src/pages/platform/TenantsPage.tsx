import { useTranslation } from 'react-i18next';
import { TenantList } from '@/components/tenants/TenantList';

export default function TenantsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('tenants.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('tenants.subtitle')}</p>
      </div>
      <TenantList />
    </div>
  );
}
