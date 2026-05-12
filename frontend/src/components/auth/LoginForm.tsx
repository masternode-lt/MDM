import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { login as loginApi } from '@/api/auth';
import { describeAxiosError } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';
import { MfaSetupDialog } from './MfaSetupDialog';
import { MfaVerifyDialog } from './MfaVerifyDialog';

function buildSchema(t: (k: string) => string) {
  return z.object({
    email: z
      .string({ required_error: t('login.errors.emailRequired') })
      .min(1, t('login.errors.emailRequired'))
      .email(t('login.errors.emailInvalid')),
    password: z
      .string({ required_error: t('login.errors.passwordRequired') })
      .min(1, t('login.errors.passwordRequired')),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function LoginForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [serverError, setServerError] = useState<string | null>(null);
  const [mfaChallengeId, setMfaChallengeId] = useState<string | null>(null);
  const [mfaSetupChallengeId, setMfaSetupChallengeId] = useState<string | null>(null);

  const schema = buildSchema(t);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const res = await loginApi(values);
      if (res.status === 'OK') {
        setAuth(res.accessToken, res.user);
        navigate('/');
      } else if (res.status === 'MFA_REQUIRED') {
        setMfaChallengeId(res.challengeId);
      } else if (res.status === 'MFA_SETUP_REQUIRED') {
        setMfaSetupChallengeId(res.challengeId);
      }
    } catch (e) {
      setServerError(t(describeAxiosError(e, 'login.errors.generic')));
    }
  });

  return (
    <>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormField
          label={t('login.email')}
          htmlFor="email"
          required
          error={form.formState.errors.email?.message}
        >
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t('login.emailPlaceholder')}
            {...form.register('email')}
          />
        </FormField>

        <FormField
          label={t('login.password')}
          htmlFor="password"
          required
          error={form.formState.errors.password?.message}
        >
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder={t('login.passwordPlaceholder')}
            {...form.register('password')}
          />
        </FormField>

        {serverError && (
          <p role="alert" className="text-sm text-destructive">
            {serverError}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? t('login.submitting') : t('login.submit')}
        </Button>
      </form>

      <MfaVerifyDialog
        open={!!mfaChallengeId}
        challengeId={mfaChallengeId}
        onClose={() => setMfaChallengeId(null)}
        onSuccess={(token, user) => {
          setMfaChallengeId(null);
          setAuth(token, user);
          navigate('/');
        }}
      />

      <MfaSetupDialog
        open={!!mfaSetupChallengeId}
        challengeId={mfaSetupChallengeId}
        onClose={() => setMfaSetupChallengeId(null)}
        onSuccess={(token, user) => {
          setMfaSetupChallengeId(null);
          setAuth(token, user);
          navigate('/');
        }}
      />
    </>
  );
}
