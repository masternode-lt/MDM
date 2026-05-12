import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/form-field';
import { setupMfa, verifyMfa } from '@/api/auth';
import { describeAxiosError } from '@/api/client';
import type { AuthUser, MfaSetupResponse } from '@/types/auth';
import { useToast } from '@/components/ui/toast';

interface Props {
  open: boolean;
  challengeId: string | null;
  onClose: () => void;
  onSuccess: (token: string, user: AuthUser) => void;
}

export function MfaSetupDialog({ open, challengeId, onClose, onSuccess }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !challengeId) {
      setSetup(null);
      setCode('');
      setError(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await setupMfa(challengeId);
        if (!cancelled) setSetup(data);
      } catch (e) {
        if (!cancelled) setError(t(describeAxiosError(e)));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, challengeId, t]);

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await verifyMfa({ challengeId, code });
      toast({ title: t('mfa.setup.success'), variant: 'success' });
      onSuccess(res.accessToken, res.user);
      setCode('');
    } catch (err) {
      setError(t(describeAxiosError(err, 'mfa.verify.errors.invalidCode')));
    } finally {
      setSubmitting(false);
    }
  };

  const copySecret = async () => {
    if (!setup?.secret) return;
    await navigator.clipboard.writeText(setup.secret);
    toast({ title: t('app.copied') });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('mfa.setup.title')}</DialogTitle>
          <DialogDescription>{t('mfa.setup.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!setup && !error && (
            <p className="text-sm text-muted-foreground">{t('app.loading')}</p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {setup && (
            <>
              <div className="flex flex-col items-center gap-2">
                <p className="text-sm font-medium">{t('mfa.setup.scanQr')}</p>
                <img
                  src={`data:image/png;base64,${setup.qrPngBase64}`}
                  alt="MFA QR"
                  className="h-48 w-48 rounded-md border bg-white p-2"
                />
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">{t('mfa.setup.manualEntry')}</p>
                <div className="flex gap-2">
                  <Input readOnly value={setup.secret} className="font-mono text-xs" />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => void copySecret()}
                    aria-label={t('app.copy')}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <form onSubmit={handleVerify} className="space-y-3">
                <FormField label={t('mfa.setup.verifyTitle')} htmlFor="mfa-setup-code">
                  <Input
                    id="mfa-setup-code"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    placeholder={t('mfa.setup.codePlaceholder')}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  />
                </FormField>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={onClose}>
                    {t('app.cancel')}
                  </Button>
                  <Button type="submit" disabled={submitting || code.length !== 6}>
                    {submitting ? t('mfa.setup.completing') : t('mfa.setup.complete')}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
