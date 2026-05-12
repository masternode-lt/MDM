import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Smartphone,
  Shield,
  Boxes,
  Users,
  ClipboardList,
  Building2,
  Activity,
  QrCode,
  User as UserIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth.store';
import { useTenant } from '@/hooks/useTenant';

interface NavItem {
  to: string;
  labelKey: string;
  Icon: typeof LayoutDashboard;
}

export function Sidebar() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const { tenantSlug } = useTenant();

  const isSuperAdmin = role === 'SUPER_ADMIN';
  const tenantBase = tenantSlug ? `/t/${tenantSlug}` : null;

  const tenantNav: NavItem[] = tenantBase
    ? [
        { to: `${tenantBase}`, labelKey: 'nav.dashboard', Icon: LayoutDashboard },
        { to: `${tenantBase}/devices`, labelKey: 'nav.devices', Icon: Smartphone },
        { to: `${tenantBase}/policies`, labelKey: 'nav.policies', Icon: Shield },
        { to: `${tenantBase}/apps`, labelKey: 'nav.apps', Icon: Boxes },
        { to: `${tenantBase}/users`, labelKey: 'nav.users', Icon: Users },
        { to: `${tenantBase}/enrollment`, labelKey: 'nav.enrollment', Icon: QrCode },
        { to: `${tenantBase}/audit`, labelKey: 'nav.audit', Icon: ClipboardList },
      ]
    : [];

  const platformNav: NavItem[] = [
    { to: '/platform', labelKey: 'nav.platformDashboard', Icon: Activity },
    { to: '/platform/tenants', labelKey: 'nav.platformTenants', Icon: Building2 },
  ];

  return (
    <aside className="hidden w-64 shrink-0 border-r bg-card lg:flex lg:flex-col">
      <div className="flex h-14 items-center gap-2 border-b px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground font-bold">
          M
        </div>
        <div>
          <p className="text-sm font-semibold">{t('app.fullName')}</p>
          <p className="text-xs text-muted-foreground">{t('app.tagline')}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto p-3">
        {tenantNav.length > 0 && (
          <div>
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('app.name')}
            </p>
            <ul className="space-y-0.5">
              {tenantNav.map(({ to, labelKey, Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === tenantBase}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {t(labelKey)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )}

        {isSuperAdmin && (
          <div>
            <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('nav.platform')}
            </p>
            <ul className="space-y-0.5">
              {platformNav.map(({ to, labelKey, Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/platform'}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-accent text-accent-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {t(labelKey)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <ul className="space-y-0.5">
            <li>
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-md px-2 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-accent-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                <UserIcon className="h-4 w-4" />
                {t('nav.profile')}
              </NavLink>
            </li>
          </ul>
        </div>
      </nav>
    </aside>
  );
}
