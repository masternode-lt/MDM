import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
import { useToast } from '@/components/ui/toast';
import { deleteTenant, listTenants } from '@/api/tenants';
import { describeAxiosError } from '@/api/client';
import { formatDateTime } from '@/lib/formats';
import type { Tenant } from '@/types/tenant';
import { TenantForm } from './TenantForm';

export function TenantList() {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({ queryKey: ['tenants'], queryFn: listTenants });

  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Tenant | null>(null);

  const removeMutation = useMutation({
    mutationFn: (slug: string) => deleteTenant(slug),
    onSuccess: () => {
      toast({ title: t('toast.deleted'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['tenants'] });
      setToDelete(null);
    },
    onError: (e) =>
      toast({ title: t(describeAxiosError(e, 'tenants.errors.deleteFailed')), variant: 'destructive' }),
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">{t('tenants.title')}</CardTitle>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          {t('tenants.create')}
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
        {!isLoading && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('tenants.table.name')}</TableHead>
                <TableHead>{t('tenants.table.slug')}</TableHead>
                <TableHead>{t('tenants.table.users')}</TableHead>
                <TableHead>{t('tenants.table.devices')}</TableHead>
                <TableHead>{t('tenants.table.status')}</TableHead>
                <TableHead>{t('tenants.table.created')}</TableHead>
                <TableHead className="text-right">{t('app.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {t('app.empty')}
                  </TableCell>
                </TableRow>
              )}
              {(data ?? []).map((tnt) => (
                <TableRow key={tnt.slug}>
                  <TableCell className="font-medium">{tnt.name}</TableCell>
                  <TableCell className="font-mono text-xs">{tnt.slug}</TableCell>
                  <TableCell>{tnt.userCount}</TableCell>
                  <TableCell>{tnt.deviceCount}</TableCell>
                  <TableCell>
                    <Badge variant={tnt.status === 'ACTIVE' ? 'success' : 'secondary'}>
                      {t(`tenants.status.${tnt.status.toLowerCase()}`)}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDateTime(tnt.createdAt, i18n.language)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setToDelete(tnt)}
                      aria-label={t('app.delete')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('tenants.create')}</DialogTitle>
          </DialogHeader>
          <TenantForm
            onSuccess={() => {
              setFormOpen(false);
              void queryClient.invalidateQueries({ queryKey: ['tenants'] });
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('app.delete')}</DialogTitle>
            <DialogDescription>
              {toDelete && t('tenants.deleteConfirm', { name: toDelete.name })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>
              {t('app.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={removeMutation.isPending}
              onClick={() => toDelete && removeMutation.mutate(toDelete.slug)}
            >
              {t('app.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
