import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { KioskPolicyBuilder } from './KioskPolicyBuilder';
import { createPolicy, getPolicy, updatePolicy } from '@/api/policies';
import { useTenant } from '@/hooks/useTenant';
import { useToast } from '@/components/ui/toast';
import { describeAxiosError } from '@/api/client';
import type { CreatePolicyRequest } from '@/types/policy';

export function PolicyForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { policyId } = useParams<{ policyId: string }>();
  const { tenantSlug } = useTenant();
  const isNew = policyId === 'new' || !policyId;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: existing, isLoading } = useQuery({
    queryKey: ['policy', tenantSlug, policyId],
    queryFn: () => getPolicy(tenantSlug!, policyId!),
    enabled: !isNew && !!tenantSlug && !!policyId,
  });

  const mutation = useMutation({
    mutationFn: async (data: CreatePolicyRequest) => {
      if (!tenantSlug) throw new Error('no tenant');
      if (isNew) return createPolicy(tenantSlug, data);
      return updatePolicy(tenantSlug, policyId!, data);
    },
    onSuccess: () => {
      toast({ title: isNew ? t('toast.created') : t('toast.updated'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['policies', tenantSlug] });
      void queryClient.invalidateQueries({ queryKey: ['policy', tenantSlug, policyId] });
      navigate(`/t/${tenantSlug}/policies`);
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  if (!isNew && isLoading) {
    return <p className="text-sm text-muted-foreground">{t('app.loading')}</p>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row items-center gap-2 space-y-0">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label={t('app.back')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <CardTitle className="text-lg">
            {isNew ? t('policies.create') : t('policies.edit')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <KioskPolicyBuilder
            initial={existing}
            submitting={mutation.isPending}
            onSubmit={(d) => mutation.mutate(d)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
