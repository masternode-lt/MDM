import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { useToast } from '@/components/ui/toast';
import { addCatalogApp, listCatalogApps, removeCatalogApp } from '@/api/policies';
import { describeAxiosError } from '@/api/client';
import { useTenant } from '@/hooks/useTenant';
import { usePermissions } from '@/hooks/usePermissions';

export default function AppsPage() {
  const { t } = useTranslation();
  const { tenantSlug } = useTenant();
  const perms = usePermissions();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['catalog', tenantSlug],
    queryFn: () => listCatalogApps(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const [open, setOpen] = useState(false);
  const [pkg, setPkg] = useState('');
  const [name, setName] = useState('');

  const addM = useMutation({
    mutationFn: () => addCatalogApp(tenantSlug!, { packageName: pkg, name }),
    onSuccess: () => {
      toast({ title: t('toast.created'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['catalog', tenantSlug] });
      setOpen(false);
      setPkg('');
      setName('');
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  const removeM = useMutation({
    mutationFn: (packageName: string) => removeCatalogApp(tenantSlug!, packageName),
    onSuccess: () => {
      toast({ title: t('toast.deleted'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['catalog', tenantSlug] });
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{t('apps.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('apps.subtitle')}</p>
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">{t('apps.title')}</CardTitle>
          {perms.canManageApps && (
            <Button onClick={() => setOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              {t('apps.addApp')}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
          {!isLoading && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('apps.table.name')}</TableHead>
                  <TableHead>{t('apps.table.package')}</TableHead>
                  <TableHead className="text-right">{t('app.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data ?? []).length === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      {t('app.empty')}
                    </TableCell>
                  </TableRow>
                )}
                {(data ?? []).map((a) => (
                  <TableRow key={a.packageName}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell className="font-mono text-xs">{a.packageName}</TableCell>
                    <TableCell className="text-right">
                      {perms.canManageApps && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeM.mutate(a.packageName)}
                          aria-label={t('apps.removeApp')}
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
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('apps.addApp')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <FormField label={t('apps.table.name')} required>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </FormField>
            <FormField label={t('apps.table.package')} required>
              <Input
                value={pkg}
                onChange={(e) => setPkg(e.target.value)}
                placeholder="com.example.app"
              />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('app.cancel')}
            </Button>
            <Button
              onClick={() => addM.mutate()}
              disabled={!pkg.trim() || !name.trim() || addM.isPending}
            >
              {t('app.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
