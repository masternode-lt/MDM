import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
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
import { verifyMfa } from '@/api/auth';
import { describeAxiosError } from '@/api/client';
import type { AuthUser } from '@/types/auth';

interface Props {
  open: boolean;
  challengeId: string | null;
  onClose: () => void;
  onSuccess: (token: string, user: AuthUser) => void;
}

export function MfaVerifyDialog({ open, challengeId, onClose, onSuccess }: Props) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await verifyMfa({ challengeId, code });
      onSuccess(res.accessToken, res.user);
      setCode('');
    } catch (err) {
      setError(t(describeAxiosError(err, 'mfa.verify.errors.invalidCode')));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setCode('');
          setError(null);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('mfa.verify.title')}</DialogTitle>
          <DialogDescription>{t('mfa.verify.description')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label={t('mfa.verify.codeLabel')} htmlFor="mfa-code" error={error ?? undefined}>
            <Input
              id="mfa-code"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              autoFocus
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('app.cancel')}
            </Button>
            <Button type="submit" disabled={submitting || code.length !== 6}>
              {submitting ? t('mfa.verify.submitting') : t('mfa.verify.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
