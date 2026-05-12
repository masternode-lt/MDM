import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { useAuthStore } from './stores/auth.store';

// Lazy-loaded pages. The Suspense fallback is rendered inside AppShell's main
// area so the sidebar stays mounted while a new page loads.
const LoginPage = lazy(() => import('./pages/LoginPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const TenantOverviewPage = lazy(() => import('./pages/tenants/TenantOverviewPage'));
const DevicesPage = lazy(() => import('./pages/tenants/DevicesPage'));
const DeviceDetailPage = lazy(() => import('./pages/tenants/DeviceDetailPage'));
const PoliciesPage = lazy(() => import('./pages/tenants/PoliciesPage'));
const PolicyFormPage = lazy(() => import('./pages/tenants/PolicyFormPage'));
const UsersPage = lazy(() => import('./pages/tenants/UsersPage'));
const AppsPage = lazy(() => import('./pages/tenants/AppsPage'));
const EnrollmentPage = lazy(() => import('./pages/tenants/EnrollmentPage'));
const AuditPage = lazy(() => import('./pages/tenants/AuditPage'));
const PlatformDashboardPage = lazy(() => import('./pages/platform/PlatformDashboardPage'));
const TenantsPage = lazy(() => import('./pages/platform/TenantsPage'));

function Fallback() {
  return <p className="text-sm text-muted-foreground">…</p>;
}

function PlatformOnly({ children }: { children: ReactNode }) {
  const role = useAuthStore.getState().user?.role;
  if (role !== 'SUPER_ADMIN') return <Navigate to="/" replace />;
  return <>{children}</>;
}

function RootRedirect() {
  // Send the user to their first tenant. SUPER_ADMIN goes to /platform.
  const user = useAuthStore.getState().user;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'SUPER_ADMIN') return <Navigate to="/platform" replace />;
  const slug = user.activeTenantSlug ?? user.tenants[0]?.slug;
  if (slug) return <Navigate to={`/t/${slug}`} replace />;
  return <Navigate to="/profile" replace />;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    element: (
      <Suspense fallback={<Fallback />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <RootRedirect />,
      },
      {
        element: (
          <Suspense fallback={<Fallback />}>
            <Outlet />
          </Suspense>
        ),
        children: [
          { path: 'profile', element: <ProfilePage /> },

          // Tenant-scoped routes
          {
            path: 't/:tenantSlug',
            children: [
              { index: true, element: <TenantOverviewPage /> },
              { path: 'dashboard', element: <DashboardPage /> },
              { path: 'devices', element: <DevicesPage /> },
              { path: 'devices/:deviceId', element: <DeviceDetailPage /> },
              { path: 'policies', element: <PoliciesPage /> },
              { path: 'policies/:policyId', element: <PolicyFormPage /> },
              { path: 'users', element: <UsersPage /> },
              { path: 'apps', element: <AppsPage /> },
              { path: 'enrollment', element: <EnrollmentPage /> },
              { path: 'audit', element: <AuditPage /> },
            ],
          },

          // Platform (SUPER_ADMIN) routes
          {
            path: 'platform',
            element: (
              <PlatformOnly>
                <Outlet />
              </PlatformOnly>
            ),
            children: [
              { index: true, element: <PlatformDashboardPage /> },
              { path: 'tenants', element: <TenantsPage /> },
            ],
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: (
      <Suspense fallback={<Fallback />}>
        <NotFoundPage />
      </Suspense>
    ),
  },
]);
