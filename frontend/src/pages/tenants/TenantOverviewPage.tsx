import DashboardPage from '../DashboardPage';

// Per-tenant overview is the same as the dashboard view (which already pulls
// counts and quick actions scoped to the active tenant). We re-export so that
// the route `/t/:tenantSlug` lands the user on a clear page even before they
// navigate deeper.
export default function TenantOverviewPage() {
  return <DashboardPage />;
}
