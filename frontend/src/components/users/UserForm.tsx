import { useTranslation } from 'react-i18next';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FormField } from '@/components/ui/form-field';
import { createUser } from '@/api/users';
import { describeAxiosError } from '@/api/client';
import { useTenant } from '@/hooks/useTenant';
import { useToast } from '@/components/ui/toast';
import type { Role } from '@/types/auth';

interface Props {
  onSuccess: () => void;
}

function buildSchema(t: (k: string) => string) {
  return z.object({
    email: z.string().email(t('login.errors.emailInvalid')),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    role: z.enum(['TENANT_ADMIN', 'TENANT_OPERATOR', 'TENANT_VIEWER']),
    tempPassword: z
      .string()
      .min(14, t('users.errors.weakPassword'))
      .regex(/[A-Z]/, t('users.errors.weakPassword'))
      .regex(/[a-z]/, t('users.errors.weakPassword'))
      .regex(/[0-9]/, t('users.errors.weakPassword'))
      .regex(/[^A-Za-z0-9]/, t('users.errors.weakPassword')),
    mfaEnforced: z.boolean().default(true),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function UserForm({ onSuccess }: Props) {
  const { t } = useTranslation();
  const { tenantSlug } = useTenant();
  const { toast } = useToast();

  const schema = buildSchema(t);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
      firstName: '',
      lastName: '',
      role: 'TENANT_VIEWER',
      tempPassword: '',
      mfaEnforced: true,
    },
  });

  const mutation = useMutation({
    mutationFn: (data: FormValues) =>
      createUser(tenantSlug!, {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        role: data.role as Role,
        tempPassword: data.tempPassword,
        mfaEnforced: data.mfaEnforced,
      }),
    onSuccess: () => {
      toast({ title: t('toast.created'), variant: 'success' });
      onSuccess();
    },
    onError: (e) =>
      toast({
        title: t(describeAxiosError(e, 'users.errors.createFailed')),
        variant: 'destructive',
      }),
  });

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((d) => mutation.mutate(d))}
      noValidate
    >
      <FormField
        label={t('users.form.email')}
        required
        htmlFor="u-email"
        error={form.formState.errors.email?.message}
      >
        <Input id="u-email" type="email" autoComplete="off" {...form.register('email')} />
      </FormField>

      <div className="grid grid-cols-2 gap-3">
        <FormField label={t('users.form.firstName')} htmlFor="u-fn">
          <Input id="u-fn" {...form.register('firstName')} />
        </FormField>
        <FormField label={t('users.form.lastName')} htmlFor="u-ln">
          <Input id="u-ln" {...form.register('lastName')} />
        </FormField>
      </div>

      <FormField label={t('users.form.role')} htmlFor="u-role">
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="u-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="TENANT_ADMIN">{t('users.roles.TENANT_ADMIN')}</SelectItem>
                <SelectItem value="TENANT_OPERATOR">{t('users.roles.TENANT_OPERATOR')}</SelectItem>
                <SelectItem value="TENANT_VIEWER">{t('users.roles.TENANT_VIEWER')}</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
      </FormField>

      <FormField
        label={t('users.form.tempPassword')}
        required
        hint={t('users.form.tempPasswordHint')}
        htmlFor="u-pwd"
        error={form.formState.errors.tempPassword?.message}
      >
        <Input id="u-pwd" type="text" autoComplete="off" {...form.register('tempPassword')} />
      </FormField>

      <div className="flex items-center justify-between rounded-md border p-3">
        <p className="text-sm font-medium">{t('users.form.mfaEnforced')}</p>
        <Controller
          control={form.control}
          name="mfaEnforced"
          render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />}
        />
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={mutation.isPending}>
          {t('app.save')}
        </Button>
      </div>
    </form>
  );
}
