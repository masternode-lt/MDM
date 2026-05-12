import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FormField } from '@/components/ui/form-field';
import { listAudit } from '@/api/audit';
import { useTenant } from '@/hooks/useTenant';
import { usePermissions } from '@/hooks/usePermissions';
import { formatDateTime } from '@/lib/formats';
import { ALL_AUDIT_ACTIONS, type AuditAction, type AuditFilters } from '@/types/audit';
import { AuditExportDialog } from './AuditExportDialog';

export function AuditTable() {
  const { t, i18n } = useTranslation();
  const { tenantSlug } = useTenant();
  const perms = usePermissions();
  const [filters, setFilters] = useState<AuditFilters>({ pageSize: 50 });
  const [exportOpen, setExportOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['audit', tenantSlug, filters],
    queryFn: () => listAudit(tenantSlug!, filters),
    enabled: !!tenantSlug,
  });

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">{t('audit.title')}</CardTitle>
        {perms.canExportAudit && (
          <Button onClick={() => setExportOpen(true)}>{t('audit.export.open')}</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-5">
          <FormField label={t('audit.filters.from')}>
            <Input
              type="datetime-local"
              value={filters.from ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value || undefined }))}
            />
          </FormField>
          <FormField label={t('audit.filters.to')}>
            <Input
              type="datetime-local"
              value={filters.to ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value || undefined }))}
            />
          </FormField>
          <FormField label={t('audit.filters.actor')}>
            <Input
              value={filters.actor ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, actor: e.target.value || undefined }))}
            />
          </FormField>
          <FormField label={t('audit.filters.action')}>
            <Select
              value={filters.actions?.[0] ?? '__ALL__'}
              onValueChange={(v) =>
                setFilters((f) => ({
                  ...f,
                  actions: v === '__ALL__' ? undefined : [v as AuditAction],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__ALL__">{t('audit.filters.all')}</SelectItem>
                {ALL_AUDIT_ACTIONS.map((a) => (
                  <SelectItem key={a} value={a}>
                    {t(`audit.actions.${a}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label={t('audit.table.success')}>
            <Select
              value={
                filters.success === undefined ? 'all' : filters.success ? 'success' : 'failure'
              }
              onValueChange={(v) =>
                setFilters((f) => ({
                  ...f,
                  success: v === 'all' ? undefined : v === 'success',
                }))
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('audit.filters.all')}</SelectItem>
                <SelectItem value="success">{t('audit.filters.success')}</SelectItem>
                <SelectItem value="failure">{t('audit.filters.failure')}</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>

        {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
        {!isLoading && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('audit.table.timestamp')}</TableHead>
                <TableHead>{t('audit.table.actor')}</TableHead>
                <TableHead>{t('audit.table.action')}</TableHead>
                <TableHead>{t('audit.table.resourceType')}</TableHead>
                <TableHead>{t('audit.table.resourceId')}</TableHead>
                <TableHead>{t('audit.table.ip')}</TableHead>
                <TableHead>{t('audit.table.success')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {t('audit.noEntries')}
                  </TableCell>
                </TableRow>
              )}
              {(data?.data ?? []).map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-xs">
                    {formatDateTime(row.timestamp, i18n.language)}
                  </TableCell>
                  <TableCell>{row.actorEmail ?? '—'}</TableCell>
                  <TableCell>{t(`audit.actions.${row.action}`)}</TableCell>
                  <TableCell>{row.resourceType ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{row.resourceId ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{row.ip ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant={row.success ? 'success' : 'destructive'}>
                      {row.success ? t('audit.successYes') : t('audit.successNo')}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <AuditExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        filters={filters}
      />
    </Card>
  );
}
