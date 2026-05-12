import { create } from 'zustand';
import type { AuthUser } from '@/types/auth';

// JWT access token lives only in memory (per ADR-005). Refresh token is stored
// as httpOnly cookie by the backend and is invisible to JS.
interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  hydrated: boolean;
  setAuth: (token: string, user: AuthUser) => void;
  setUser: (user: AuthUser | null) => void;
  setAccessToken: (token: string | null) => void;
  setActiveTenant: (slug: string | undefined) => void;
  clear: () => void;
  markHydrated: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  hydrated: false,
  setAuth: (token, user) =>
    set({
      accessToken: token,
      user: {
        ...user,
        activeTenantSlug: user.activeTenantSlug ?? user.tenants[0]?.slug,
      },
    }),
  setUser: (user) => set({ user }),
  setAccessToken: (token) => set({ accessToken: token }),
  setActiveTenant: (slug) =>
    set((s) => (s.user ? { user: { ...s.user, activeTenantSlug: slug } } : {})),
  clear: () => set({ accessToken: null, user: null }),
  markHydrated: () => set({ hydrated: true }),
}));

// Snapshot accessor used by axios interceptors and other non-React callers.
export function getAccessToken(): string | null {
  return useAuthStore.getState().accessToken;
}
