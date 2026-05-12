import { useTranslation } from 'react-i18next';
import { UserList } from '@/components/users/UserList';

export default function UsersPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('users.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('users.subtitle')}</p>
      </div>
      <UserList />
    </div>
  );
}
