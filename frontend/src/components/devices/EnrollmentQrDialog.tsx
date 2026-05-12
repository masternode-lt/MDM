import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { createEnrollmentToken, type EnrollmentTokenResponse } from '@/api/enrollment';
import { describeAxiosError } from '@/api/client';
import { useTenant } from '@/hooks/useTenant';

interface Props {
  open: boolean;
  policyId?: string;
  ttlMinutes?: number;
  oneTime?: boolean;
  onClose: () => void;
}

function downloadBase64(base64: string, filename: string, mime: string) {
  const decoded = atob(base64);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i += 1) bytes[i] = decoded.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function EnrollmentQrDialog({ open, policyId, ttlMinutes = 60, oneTime = false, onClose }: Props) {
  const { t } = useTranslation();
  const { tenantSlug } = useTenant();
  const [token, setToken] = useState<EnrollmentTokenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !tenantSlug) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await createEnrollmentToken(tenantSlug, { policyId, ttlMinutes, oneTime });
        if (!cancelled) setToken(res);
      } catch (e) {
        if (!cancelled) setError(t(describeAxiosError(e)));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, tenantSlug, policyId, ttlMinutes, oneTime, t]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setToken(null);
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('enrollment.qr.dialogTitle')}</DialogTitle>
          <DialogDescription>
            {t('enrollment.qr.dialogDescription', { minutes: ttlMinutes })}
          </DialogDescription>
        </DialogHeader>

        {loading && <p className="text-sm text-muted-foreground">{t('enrollment.qr.generating')}</p>}
        {error && <p className="text-sm text-destructive">{error}</p>}

        {token && (
          <div className="space-y-4">
            <div className="flex justify-center">
              <img
                src={`data:image/png;base64,${token.qrPngBase64}`}
                alt="Enrollment QR"
                className="h-64 w-64 rounded-md border bg-white p-3"
              />
            </div>

            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-semibold">{t('enrollment.qr.instructions.title')}</p>
              <ol className="ml-5 mt-2 list-decimal space-y-1 text-muted-foreground">
                <li>{t('enrollment.qr.instructions.step1')}</li>
                <li>{t('enrollment.qr.instructions.step2')}</li>
                <li>{t('enrollment.qr.instructions.step3')}</li>
                <li>{t('enrollment.qr.instructions.step4')}</li>
                <li>{t('enrollment.qr.instructions.step5')}</li>
              </ol>
            </div>
          </div>
        )}

        <DialogFooter>
          {token && (
            <>
              <Button
                variant="outline"
                onClick={() => downloadBase64(token.qrPngBase64, `enrollment-${token.token.slice(0, 8)}.png`, 'image/png')}
              >
                <Download className="mr-2 h-4 w-4" />
                {t('enrollment.qr.downloadPng')}
              </Button>
              <Button
                onClick={() =>
                  downloadBase64(
                    token.qrPdfBase64,
                    `enrollment-${token.token.slice(0, 8)}.pdf`,
                    'application/pdf',
                  )
                }
              >
                <Download className="mr-2 h-4 w-4" />
                {t('enrollment.qr.downloadPdf')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
