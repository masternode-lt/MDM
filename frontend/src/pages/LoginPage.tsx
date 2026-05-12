import { useEffect } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoginForm } from '@/components/auth/LoginForm';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/components/ui/toast';

export default function LoginPage() {
  const { t } = useTranslation();
  const { isAuthenticated, hydrated } = useAuth();
  const [params] = useSearchParams();
  const { toast } = useToast();

  // Surface a toast if we got bounced here because the session expired.
  useEffect(() => {
    if (params.get('expired') === '1') {
      toast({ title: t('session.expired'), variant: 'destructive' });
    }
  }, [params, toast, t]);

  if (hydrated && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t('app.fullName')}</h1>
            <p className="text-xs text-muted-foreground">{t('app.tagline')}</p>
          </div>
          <LanguageSwitcher />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{t('login.title')}</CardTitle>
            <CardDescription>{t('login.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
