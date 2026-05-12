import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth.store';
import { logout as apiLogout, me as apiMe } from '@/api/auth';

// Convenience hook that exposes the auth slice + a logout helper.
export function useAuth() {
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const hydrated = useAuthStore((s) => s.hydrated);
  const clear = useAuthStore((s) => s.clear);
  const markHydrated = useAuthStore((s) => s.markHydrated);
  const setUser = useAuthStore((s) => s.setUser);
  const setAccessToken = useAuthStore((s) => s.setAccessToken);

  // On boot, if we have no in-memory access token, try to silently mint one
  // from the refresh cookie. This handles a hard reload while signed in.
  useEffect(() => {
    if (hydrated) return;
    let cancelled = false;
    (async () => {
      try {
        if (!accessToken) {
          const res = await fetch('/api/auth/refresh', {
            method: 'POST',
            credentials: 'include',
          });
          if (res.ok) {
            const json = (await res.json()) as { accessToken: string };
            if (!cancelled) setAccessToken(json.accessToken);
            const u = await apiMe();
            if (!cancelled) setUser(u);
          }
        } else if (!user) {
          const u = await apiMe();
          if (!cancelled) setUser(u);
        }
      } catch {
        // Silent: user remains unauthenticated.
      } finally {
        if (!cancelled) markHydrated();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, accessToken, user, markHydrated, setAccessToken, setUser]);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } catch {
      // Even if the network call fails we wipe local state.
    } finally {
      clear();
      navigate('/login', { replace: true });
    }
  }, [clear, navigate]);

  return {
    isAuthenticated: !!accessToken && !!user,
    user,
    accessToken,
    hydrated,
    logout,
  } as const;
}
