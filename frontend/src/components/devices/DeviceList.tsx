import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Smartphone, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { listDevices } from '@/api/devices';
import { useTenant } from '@/hooks/useTenant';
import { formatDateTime, formatPercent } from '@/lib/formats';
import type { Device } from '@/types/device';

function statusVariant(status: Device['status']): 'default' | 'destructive' | 'secondary' | 'warning' | 'success' {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'INACTIVE':
    case 'PROVISIONING':
      return 'secondary';
    case 'LOST':
    case 'DISABLED':
      return 'warning';
    case 'WIPED':
      return 'destructive';
    default:
      return 'default';
  }
}

export function DeviceList() {
  const { t, i18n } = useTranslation();
  const { tenantSlug } = useTenant();
  const [search, setSearch] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['devices', tenantSlug],
    queryFn: () => listDevices(tenantSlug!),
    enabled: !!tenantSlug,
  });

  const filtered = useMemo(() => {
    const all = data ?? [];
    if (!search.trim()) return all;
    const q = search.trim().toLowerCase();
    return all.filter((d) =>
      [d.name, d.model, d.imei, d.serial, d.policyName]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q)),
    );
  }, [data, search]);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">{t('devices.title')}</CardTitle>
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t('app.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8"
          />
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">{t('app.loading')}</p>}
        {isError && <p className="text-sm text-destructive">{t('errors.unknown')}</p>}
        {!isLoading && !isError && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('devices.table.name')}</TableHead>
                <TableHead>{t('devices.table.model')}</TableHead>
                <TableHead>{t('devices.table.imei')}</TableHead>
                <TableHead>{t('devices.table.os')}</TableHead>
                <TableHead>{t('devices.table.battery')}</TableHead>
                <TableHead>{t('devices.table.lastSync')}</TableHead>
                <TableHead>{t('devices.table.policy')}</TableHead>
                <TableHead>{t('devices.table.compliance')}</TableHead>
                <TableHead>{t('devices.table.status')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground">
                    {t('app.empty')}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <Link
                      to={`/t/${tenantSlug}/devices/${d.id}`}
                      className="flex items-center gap-2 font-medium hover:underline"
                    >
                      <Smartphone className="h-4 w-4 text-muted-foreground" />
                      {d.name}
                    </Link>
                  </TableCell>
                  <TableCell>{d.model ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{d.imei ?? '—'}</TableCell>
                  <TableCell>{d.osVersion ?? '—'}</TableCell>
                  <TableCell>
                    {d.battery !== undefined ? formatPercent(d.battery, i18n.language) : '—'}
                  </TableCell>
                  <TableCell className="text-xs">
                    {d.lastSyncAt ? formatDateTime(d.lastSyncAt, i18n.language) : '—'}
                  </TableCell>
                  <TableCell>{d.policyName ?? '—'}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        d.compliance === 'COMPLIANT'
                          ? 'success'
                          : d.compliance === 'NON_COMPLIANT'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {t(
                        `devices.compliance.${
                          d.compliance === 'COMPLIANT'
                            ? 'compliant'
                            : d.compliance === 'NON_COMPLIANT'
                              ? 'nonCompliant'
                              : 'unknown'
                        }`,
                      )}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(d.status)}>
                      {t(`devices.status.${d.status.toLowerCase()}`)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
