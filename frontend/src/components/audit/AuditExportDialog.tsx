import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { FormField } from '@/components/ui/form-field';
import { exportAudit } from '@/api/audit';
import { describeAxiosError } from '@/api/client';
import { useTenant } from '@/hooks/useTenant';
import { useToast } from '@/components/ui/toast';
import type { AuditFilters } from '@/types/audit';

interface Props {
  open: boolean;
  filters: AuditFilters;
  onClose: () => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function AuditExportDialog({ open, filters, onClose }: Props) {
  const { t } = useTranslation();
  const { tenantSlug } = useTenant();
  const { toast } = useToast();
  const [format, setFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [includeManifest, setIncludeManifest] = useState(true);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!tenantSlug) throw new Error('no tenant');
      return exportAudit(tenantSlug, { format, filters, includeManifest });
    },
    onSuccess: (artifacts) => {
      downloadBlob(artifacts.data, artifacts.filename);
      if (artifacts.manifest && artifacts.manifestFilename) {
        downloadBlob(artifacts.manifest, artifacts.manifestFilename);
      }
      toast({ title: t('toast.exportReady'), variant: 'success' });
      onClose();
    },
    onError: (e) => toast({ title: t(describeAxiosError(e)), variant: 'destructive' }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('audit.export.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('audit.export.dialogDescription')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <FormField label={t('audit.export.format')}>
            <Select value={format} onValueChange={(v) => setFormat(v as 'CSV' | 'JSON')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="CSV">{t('audit.export.formatCsv')}</SelectItem>
                <SelectItem value="JSON">{t('audit.export.formatJson')}</SelectItem>
              </SelectContent>
            </Select>
          </FormField>

          <div className="flex items-center justify-between rounded-md border p-3">
            <p className="text-sm font-medium">{t('audit.export.includeManifest')}</p>
            <Switch checked={includeManifest} onCheckedChange={setIncludeManifest} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('app.cancel')}
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? t('audit.export.submitting') : t('audit.export.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
