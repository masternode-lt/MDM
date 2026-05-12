import { useTranslation } from 'react-i18next';
import { PolicyList } from '@/components/policies/PolicyList';

export default function PoliciesPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('policies.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('policies.subtitle')}</p>
      </div>
      <PolicyList />
    </div>
  );
}
