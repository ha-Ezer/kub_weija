import { type ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AppLayout } from './layout/AppLayout';
import { TenanciesPage } from './pages/TenanciesPage';
import { AuditPage } from './pages/AuditPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { DashboardPage } from './pages/DashboardPage';
import { PropertiesPage } from './pages/PropertiesPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { VacanciesBrowsePage } from './pages/VacanciesBrowsePage';
import { VacancyDetailPage } from './pages/VacancyDetailPage';
import { InvitePage } from './pages/InvitePage';
import { AgentBidsPage } from './pages/AgentBidsPage';

function RequireAuth({ children }: { children: ReactElement }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-950 text-sm text-slate-500">
        Loading…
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
      <Route path="/vacancies/:vacancyId" element={<VacancyDetailPage />} />
      <Route path="/vacancies" element={<VacanciesBrowsePage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="properties" element={<PropertiesPage />} />
        <Route path="properties/:id" element={<PropertyDetailPage />} />
        <Route path="rooms" element={<TenanciesPage />} />
        <Route
          path="tenants"
          element={<ComingSoonPage title="Tenants" workUnits="WU-011 Tenancies, WU-012 Tenant invitation" />}
        />
        <Route path="tickets" element={<ComingSoonPage title="Tickets" workUnits="WU-013 Tickets, WU-028 Kanban" />} />
        <Route path="bids" element={<AgentBidsPage />} />
        <Route path="my-tenancy" element={<ComingSoonPage title="My tenancy" workUnits="WU-011 tenant APIs" />} />
        <Route path="settings" element={<ComingSoonPage title="Settings" workUnits="WU-030" />} />
        <Route path="profile" element={<ComingSoonPage title="Profile" workUnits="WU-006 Users profile" />} />
        <Route path="audit" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
