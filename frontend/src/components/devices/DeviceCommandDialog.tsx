import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { useToast } from '@/components/ui/toast';
import { issueCommand } from '@/api/devices';
import { describeAxiosError } from '@/api/client';
import { useTenant } from '@/hooks/useTenant';
import { useAuthStore } from '@/stores/auth.store';
import type { DeviceCommandType } from '@/types/device';

interface Props {
  open: boolean;
  deviceId: string;
  command: DeviceCommandType | null;
  onClose: () => void;
}

const DESTRUCTIVE: DeviceCommandType[] = ['WIPE', 'RELINQUISH_OWNERSHIP'];
const PASSWORD_RESET: DeviceCommandType[] = ['RESET_PASSWORD'];

export function DeviceCommandDialog({ open, deviceId, command, onClose }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { tenantSlug } = useTenant();
  const userEmail = useAuthStore((s) => s.user?.email ?? '');
  const queryClient = useQueryClient();

  const [reason, setReason] = useState('');
  const [confirmUsername, setConfirmUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const destructive = !!command && DESTRUCTIVE.includes(command);
  const isPasswordReset = !!command && PASSWORD_RESET.includes(command);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!command || !tenantSlug) throw new Error('missing command');
      return issueCommand(tenantSlug, deviceId, {
        type: command,
        reason: reason.trim(),
        confirmUsername: destructive ? confirmUsername.trim() : undefined,
        newPassword: isPasswordReset ? newPassword || undefined : undefined,
      });
    },
    onSuccess: () => {
      toast({ title: t('devices.commands.issued'), variant: 'success' });
      void queryClient.invalidateQueries({ queryKey: ['device', tenantSlug, deviceId] });
      void queryClient.invalidateQueries({ queryKey: ['audit', tenantSlug] });
      reset();
      onClose();
    },
    onError: (e) => setError(t(describeAxiosError(e, 'devices.commands.failed'))),
  });

  const reset = () => {
    setReason('');
    setConfirmUsername('');
    setNewPassword('');
    setError(null);
  };

  const canSubmit =
    !!command &&
    reason.trim().length > 0 &&
    (!destructive || confirmUsername.trim() === userEmail);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {command
              ? t('devices.commands.confirmTitle', {
                  action: t(`devices.commands.${command}`),
                })
              : ''}
          </DialogTitle>
          <DialogDescription>
            {destructive
              ? t('devices.commands.confirmBodyDestructive')
              : t('devices.commands.confirmBody')}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) mutation.mutate();
          }}
        >
          <FormField label={t('devices.commands.reason')} htmlFor="reason" required>
            <Input
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('devices.commands.reasonPlaceholder')}
              autoFocus
            />
          </FormField>

          {destructive && (
            <FormField
              label={t('devices.commands.confirmUsername')}
              htmlFor="confirm-username"
              hint={userEmail}
              required
            >
              <Input
                id="confirm-username"
                value={confirmUsername}
                onChange={(e) => setConfirmUsername(e.target.value)}
              />
            </FormField>
          )}

          {isPasswordReset && (
            <FormField
              label={t('devices.commands.newPassword')}
              htmlFor="new-password"
              hint={t('devices.commands.newPasswordHint')}
            >
              <Input
                id="new-password"
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </FormField>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('app.cancel')}
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              disabled={!canSubmit || mutation.isPending}
            >
              {mutation.isPending ? t('devices.commands.issuing') : t('app.confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
