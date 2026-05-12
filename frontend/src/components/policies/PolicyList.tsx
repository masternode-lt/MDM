import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTenant } from '@/hooks/useTenant';
import { usePermissions } from '@/hooks/usePermissions';
import { deletePolicy, listPolicies } from '@/api/policies';
import { describeAxiosError } from '@/api/client';
import { useToast } from '@/components/ui/toast';
import { formatDateTime } from '@/lib/formats';
import type { Policy } from '@/types/policy';

export function PolicyList() {
  const { t, i18n } = useTranslation();
  const { tenantSlug } = useTenant();
  const navigate = useNavigate();
  const perms = usePermissions();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['policies', tenantSlug],
    queryFn: () => listPolicies(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const [toDelete, setToDelete] = useState<Policy | null>(null);

  const removeMutation = useMutation({
    mutationFn: (id: string) => deletePolicy(tenantSlug!, id),
    onSuccess: () => {
      toast({ title: t('toast.deleted'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['policies', tenantSlug] });
      setToDelete(null);
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">{t('policies.title')}</CardTitle>
        {perms.canManagePolicies && (
          <Button onClick={() => navigate(`/t/${tenantSlug}/policies/new`)}>
            <Plus className="mr-2 h-4 w-4" />
            {t('policies.create')}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
        {!isLoading && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('policies.table.name')}</TableHead>
                <TableHead>{t('policies.table.type')}</TableHead>
                <TableHead>{t('policies.table.devices')}</TableHead>
                <TableHead>{t('policies.table.version')}</TableHead>
                <TableHead>{t('policies.table.updated')}</TableHead>
                <TableHead className="text-right">{t('app.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    {t('app.empty')}
                  </TableCell>
                </TableRow>
              )}
              {(data ?? []).map((p) => (
                <TableRow
                  key={p.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/t/${tenantSlug}/policies/${p.id}`)}
                >
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>{t(`policies.types.${p.type}`)}</TableCell>
                  <TableCell>{p.deviceCount}</TableCell>
                  <TableCell>v{p.version}</TableCell>
                  <TableCell>{formatDateTime(p.updatedAt, i18n.language)}</TableCell>
                  <TableCell className="text-right">
                    {perms.canManagePolicies && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setToDelete(p);
                        }}
                        aria-label={t('app.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('app.delete')}</DialogTitle>
            <DialogDescription>
              {toDelete ? t('policies.deleteConfirm', { name: toDelete.name }) : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              {t('app.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={removeMutation.isPending}
              onClick={() => toDelete && removeMutation.mutate(toDelete.id)}
            >
              {t('app.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
