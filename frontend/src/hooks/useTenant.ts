import { useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth.store';
import { useTenantStore } from '@/stores/tenant.store';

// Resolves the active tenant slug. Priority:
// 1. `:tenantSlug` route param (when on /t/:tenantSlug/... routes)
// 2. `activeTenantSlug` from the auth store (chosen by the user)
// 3. First tenant in user's membership list
// Also persists the chosen slug so that a refresh keeps the same tenant.
export function useTenant() {
  const params = useParams<{ tenantSlug?: string }>();
  const user = useAuthStore((s) => s.user);
  const setActiveTenant = useAuthStore((s) => s.setActiveTenant);
  const preferredSlug = useTenantStore((s) => s.preferredSlug);
  const setPreferredSlug = useTenantStore((s) => s.setPreferredSlug);

  const slug = useMemo(() => {
    if (params.tenantSlug) return params.tenantSlug;
    if (user?.activeTenantSlug) return user.activeTenantSlug;
    if (preferredSlug && user?.tenants.some((t) => t.slug === preferredSlug)) {
      return preferredSlug;
    }
    return user?.tenants[0]?.slug;
  }, [params.tenantSlug, user, preferredSlug]);

  useEffect(() => {
    if (slug && user && slug !== user.activeTenantSlug) {
      setActiveTenant(slug);
    }
    if (slug && slug !== preferredSlug) {
      setPreferredSlug(slug);
    }
  }, [slug, user, preferredSlug, setActiveTenant, setPreferredSlug]);

  const tenant = useMemo(
    () => user?.tenants.find((t) => t.slug === slug),
    [slug, user],
  );

  return {
    tenantSlug: slug,
    tenant,
    tenants: user?.tenants ?? [],
  } as const;
}
