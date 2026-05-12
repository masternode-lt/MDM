import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useIdleTimer } from 'react-idle-timer';
import { useTranslation } from 'react-i18next';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useAuth } from '@/hooks/useAuth';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 min
const WARNING_BEFORE_MS = 60 * 1000; // warn 1 min before logout

export function AppShell() {
  const { isAuthenticated, hydrated, logout } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();
  const [warningOpen, setWarningOpen] = useState(false);
  const [countdown, setCountdown] = useState(60);

  const { reset, getRemainingTime } = useIdleTimer({
    timeout: IDLE_TIMEOUT_MS,
    promptBeforeIdle: WARNING_BEFORE_MS,
    onPrompt: () => setWarningOpen(true),
    onIdle: () => {
      setWarningOpen(false);
      void logout();
    },
    onActive: () => setWarningOpen(false),
    crossTab: true,
    syncTimers: 200,
    disabled: !isAuthenticated,
  });

  // Update countdown while the warning is showing.
  useEffect(() => {
    if (!warningOpen) return;
    const id = setInterval(() => {
      setCountdown(Math.max(0, Math.round(getRemainingTime() / 1000)));
    }, 500);
    return () => clearInterval(id);
  }, [warningOpen, getRemainingTime]);

  if (!hydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">{t('app.loading')}</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>

      <Dialog open={warningOpen} onOpenChange={setWarningOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('session.idleWarningTitle')}</DialogTitle>
            <DialogDescription>
              {t('session.idleWarningBody', { seconds: countdown })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => void logout()}>
              {t('session.logoutNow')}
            </Button>
            <Button
              onClick={() => {
                reset();
                setWarningOpen(false);
              }}
            >
              {t('session.extend')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
