import { type ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AppLayout } from './layout/AppLayout';
import { MarketplaceLayout } from './layout/MarketplaceLayout';
import { TenanciesPage } from './pages/TenanciesPage';
import { AuditPage } from './pages/AuditPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { DashboardPage } from './pages/DashboardPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { SettingsPage } from './pages/SettingsPage';
import { TicketsPage } from './pages/TicketsPage';
import BrowsePage from './pages/BrowsePage';
import { ListingDetailPage } from './pages/ListingDetailPage';
import { VacancyLegacyRedirect } from './pages/VacancyLegacyRedirect';
import { BrowseRoomRedirect } from './pages/BrowseRoomRedirect';
import { NotFoundRedirect } from './pages/NotFoundRedirect';
import TokensPage from './pages/TokensPage';
import { MyUnlocksPage } from './pages/MyUnlocksPage';
import { ViewingsPage } from './pages/ViewingsPage';
import { InvitePage } from './pages/InvitePage';
import { AgentBidsPage } from './pages/AgentBidsPage';
import { MyTenancyPage } from './pages/MyTenancyPage';
import { TenantsPage } from './pages/TenantsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminJobsPage } from './pages/AdminJobsPage';
import { AdminHealthPage } from './pages/AdminHealthPage';
import { AdminFeatureFlagsPage } from './pages/AdminFeatureFlagsPage';
import { AdminTokenAnalyticsPage } from './pages/AdminTokenAnalyticsPage';
import { AnnouncementDetailPage } from './pages/AnnouncementDetailPage';
import { AnnouncementsInboxPage } from './pages/AnnouncementsInboxPage';
import { AnnouncementsManagePage } from './pages/AnnouncementsManagePage';
import { TeamPage } from './pages/TeamPage';
import { RequireSuperAdmin } from './components/RequireSuperAdmin';
import { AppPageBackdrop } from './components/AppPageBackdrop';
import { MARKETPLACE_HOME } from './lib/marketplaceRoutes';

function RequireAuth({ children }: { children: ReactElement }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-sm text-slate-500">
        <AppPageBackdrop variant="subtle" radialPreset="app" />
        <span className="relative z-10">Loading…</span>
      </div>
    );
  }
  if (!user) {
    const redirect = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirect)}`} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/invite/:token" element={<InvitePage />} />
      <Route element={<MarketplaceLayout />}>
        <Route index element={<BrowsePage />} />
        <Route path="listing/:roomId" element={<ListingDetailPage />} />
        <Route path="browse" element={<Navigate to={MARKETPLACE_HOME} replace />} />
        <Route path="browse/:roomId" element={<BrowseRoomRedirect />} />
        <Route path="vacancies" element={<Navigate to={MARKETPLACE_HOME} replace />} />
        <Route path="vacancies/:vacancyId" element={<VacancyLegacyRedirect />} />
      </Route>
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="properties" element={<PropertiesPage />} />
        <Route path="properties/:id" element={<PropertyDetailPage />} />
        <Route path="rooms" element={<TenanciesPage />} />
        <Route path="tenants" element={<TenantsPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="bids" element={<AgentBidsPage />} />
        <Route path="my-tenancy" element={<MyTenancyPage />} />
        <Route path="announcements/manage" element={<AnnouncementsManagePage />} />
        <Route path="announcements" element={<AnnouncementsInboxPage />} />
        <Route path="announcements/:id" element={<AnnouncementDetailPage />} />
        <Route path="team" element={<TeamPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="tokens" element={<TokensPage />} />
        <Route path="my-unlocks" element={<MyUnlocksPage />} />
        <Route path="viewings" element={<ViewingsPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route
          path="admin/users"
          element={
            <RequireSuperAdmin>
              <AdminUsersPage />
            </RequireSuperAdmin>
          }
        />
        <Route
          path="admin/jobs"
          element={
            <RequireSuperAdmin>
              <AdminJobsPage />
            </RequireSuperAdmin>
          }
        />
        <Route
          path="admin/health"
          element={
            <RequireSuperAdmin>
              <AdminHealthPage />
            </RequireSuperAdmin>
          }
        />
        <Route
          path="admin/feature-flags"
          element={
            <RequireSuperAdmin>
              <AdminFeatureFlagsPage />
            </RequireSuperAdmin>
          }
        />
        <Route
          path="admin/token-analytics"
          element={
            <RequireSuperAdmin>
              <AdminTokenAnalyticsPage />
            </RequireSuperAdmin>
          }
        />
      </Route>
      <Route path="*" element={<NotFoundRedirect />} />
    </Routes>
  );
}
