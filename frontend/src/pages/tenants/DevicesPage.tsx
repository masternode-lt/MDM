import { useTranslation } from 'react-i18next';
import { DeviceList } from '@/components/devices/DeviceList';

export default function DevicesPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('devices.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('devices.subtitle')}</p>
      </div>
      <DeviceList />
    </div>
  );
}
