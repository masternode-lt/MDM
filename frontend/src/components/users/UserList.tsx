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
import { deleteUser, listUsers } from '@/api/users';
import { describeAxiosError } from '@/api/client';
import { useTenant } from '@/hooks/useTenant';
import { usePermissions } from '@/hooks/usePermissions';
import { formatDateTime } from '@/lib/formats';
import type { TenantUser } from '@/types/user';
import { UserForm } from './UserForm';

export function UserList() {
  const { t, i18n } = useTranslation();
  const { tenantSlug } = useTenant();
  const perms = usePermissions();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['users', tenantSlug],
    queryFn: () => listUsers(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<TenantUser | null>(null);

  const removeMutation = useMutation({
    mutationFn: (id: string) => deleteUser(tenantSlug!, id),
    onSuccess: () => {
      toast({ title: t('toast.deleted'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['users', tenantSlug] });
      setToDelete(null);
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">{t('users.title')}</CardTitle>
        {perms.canManageUsers && (
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {t('users.create')}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
        {!isLoading && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('users.table.email')}</TableHead>
                <TableHead>{t('users.table.name')}</TableHead>
                <TableHead>{t('users.table.role')}</TableHead>
                <TableHead>{t('users.table.mfa')}</TableHead>
                <TableHead>{t('users.table.lastLogin')}</TableHead>
                <TableHead>{t('users.table.status')}</TableHead>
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
              {(data ?? []).map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.email}</TableCell>
                  <TableCell>
                    {[u.firstName, u.lastName].filter(Boolean).join(' ') || '—'}
                  </TableCell>
                  <TableCell>{t(`users.roles.${u.role}`)}</TableCell>
                  <TableCell>
                    <Badge variant={u.mfaEnabled ? 'success' : u.mfaEnforced ? 'warning' : 'secondary'}>
                      {t(
                        `users.mfaStatus.${u.mfaEnabled ? 'enabled' : u.mfaEnforced ? 'required' : 'disabled'}`,
                      )}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {u.lastLoginAt ? formatDateTime(u.lastLoginAt, i18n.language) : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.active ? 'success' : 'secondary'}>
                      {u.active ? t('tenants.status.active') : t('tenants.status.inactive')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {perms.canManageUsers && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setToDelete(u)}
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('users.create')}</DialogTitle>
          </DialogHeader>
          <UserForm
            onSuccess={() => {
              setFormOpen(false);
              void queryClient.invalidateQueries({ queryKey: ['users', tenantSlug] });
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('app.delete')}</DialogTitle>
            <DialogDescription>
              {toDelete && t('users.deleteConfirm', { email: toDelete.email })}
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
