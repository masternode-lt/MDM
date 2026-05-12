import { useMemo } from 'react';
import { useAuthStore } from '@/stores/auth.store';
import { buildPermissions, type PermissionMap } from '@/lib/permissions';

export function usePermissions(): PermissionMap {
  const role = useAuthStore((s) => s.user?.role);
  return useMemo(() => buildPermissions(role ?? null), [role]);
}
