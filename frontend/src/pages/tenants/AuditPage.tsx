import { useTranslation } from 'react-i18next';
import { AuditTable } from '@/components/audit/AuditTable';

export default function AuditPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('audit.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('audit.subtitle')}</p>
      </div>
      <AuditTable />
    </div>
  );
}
