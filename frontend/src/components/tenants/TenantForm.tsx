import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { createTenant } from '@/api/tenants';
import { describeAxiosError } from '@/api/client';
import { useToast } from '@/components/ui/toast';

interface Props {
  onSuccess: () => void;
}

function buildSchema(t: (k: string) => string) {
  return z.object({
    name: z.string().min(1, t('errors.validation')),
    slug: z
      .string()
      .min(2)
      .regex(/^[a-z0-9-]+$/, t('tenants.form.slugHint')),
    contactEmail: z.string().email(t('login.errors.emailInvalid')).optional().or(z.literal('')),
  });
}

type FormValues = z.infer<ReturnType<typeof buildSchema>>;

export function TenantForm({ onSuccess }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const schema = buildSchema(t);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', slug: '', contactEmail: '' },
  });

  const mutation = useMutation({
    mutationFn: (data: FormValues) =>
      createTenant({
        name: data.name,
        slug: data.slug,
        contactEmail: data.contactEmail || undefined,
      }),
    onSuccess: () => {
      toast({ title: t('toast.created'), variant: 'success' });
      onSuccess();
    },
    onError: (e) =>
      toast({
        title: t(describeAxiosError(e, 'tenants.errors.createFailed')),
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
        label={t('tenants.form.name')}
        required
        htmlFor="tenant-name"
        error={form.formState.errors.name?.message}
      >
        <Input
          id="tenant-name"
          placeholder={t('tenants.form.namePlaceholder')}
          {...form.register('name')}
        />
      </FormField>

      <FormField
        label={t('tenants.form.slug')}
        required
        htmlFor="tenant-slug"
        hint={t('tenants.form.slugHint')}
        error={form.formState.errors.slug?.message}
      >
        <Input
          id="tenant-slug"
          placeholder={t('tenants.form.slugPlaceholder')}
          {...form.register('slug')}
        />
      </FormField>

      <FormField
        label={t('tenants.form.contactEmail')}
        htmlFor="tenant-email"
        error={form.formState.errors.contactEmail?.message}
      >
        <Input
          id="tenant-email"
          type="email"
          placeholder={t('tenants.form.contactEmailPlaceholder')}
          {...form.register('contactEmail')}
        />
      </FormField>

      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={mutation.isPending}>
          {t('app.save')}
        </Button>
      </div>
    </form>
  );
}
