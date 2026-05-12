import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { FormField } from '@/components/ui/form-field';
import { useAuth } from '@/hooks/useAuth';
import { changePassword } from '@/api/auth';
import { describeAxiosError } from '@/api/client';
import { useToast } from '@/components/ui/toast';

function pwdSchema(t: (k: string) => string) {
  return z
    .object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(14, t('users.errors.weakPassword')),
      newPasswordConfirm: z.string().min(14),
    })
    .refine((d) => d.newPassword === d.newPasswordConfirm, {
      path: ['newPasswordConfirm'],
      message: t('errors.validation'),
    });
}

type PwdValues = z.infer<ReturnType<typeof pwdSchema>>;

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();

  const form = useForm<PwdValues>({
    resolver: zodResolver(pwdSchema(t)),
    defaultValues: { currentPassword: '', newPassword: '', newPasswordConfirm: '' },
  });

  const mutation = useMutation({
    mutationFn: (d: PwdValues) =>
      changePassword({ currentPassword: d.currentPassword, newPassword: d.newPassword }),
    onSuccess: () => {
      toast({ title: t('profile.passwordChanged'), variant: 'success' });
      form.reset();
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('profile.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('profile.subtitle')}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('profile.info')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('users.form.email')}</span>
            <span className="font-medium">{user?.email}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('users.form.role')}</span>
            <span>{user && t(`users.roles.${user.role}`)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t('profile.mfaTitle')}</span>
            <Badge variant={user?.mfaEnabled ? 'success' : 'secondary'}>
              {user?.mfaEnabled ? t('profile.mfaEnabled') : t('profile.mfaDisabled')}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('profile.changePassword')}</CardTitle>
          <CardDescription>{t('profile.security')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-3"
            onSubmit={form.handleSubmit((d) => mutation.mutate(d))}
            noValidate
          >
            <FormField label={t('profile.currentPassword')} required>
              <Input type="password" autoComplete="current-password" {...form.register('currentPassword')} />
            </FormField>
            <FormField
              label={t('profile.newPassword')}
              required
              error={form.formState.errors.newPassword?.message}
            >
              <Input type="password" autoComplete="new-password" {...form.register('newPassword')} />
            </FormField>
            <FormField
              label={t('profile.newPasswordConfirm')}
              required
              error={form.formState.errors.newPasswordConfirm?.message}
            >
              <Input
                type="password"
                autoComplete="new-password"
                {...form.register('newPasswordConfirm')}
              />
            </FormField>
            <Button type="submit" disabled={mutation.isPending}>
              {t('app.save')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
