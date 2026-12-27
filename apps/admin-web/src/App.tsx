import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './layouts/AdminLayout';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { BookingsControlPage, PricingPage } from './pages/BookingsAndPricingPages';
import { CitiesPage } from './pages/CitiesPage';
import { CmsManagerPage, CouponsManagerPage } from './pages/CmsAndCouponsPages';
import { DashboardPage } from './pages/DashboardPage';
import { FinancePage, SubscriptionsPage } from './pages/FinanceAndSubscriptionsPages';
import {
  AuditLogsPage,
  SettingsAdminPage,
  SupportAdminPage,
} from './pages/GovernancePages';
import { ChatSupportPage } from './pages/ChatSupportPage';
import { SocietyPlansPage } from './pages/SocietyPlansPage';
import { B2BManagementPage } from './pages/B2BManagementPage';
import { DynamicConfigPage } from './pages/DynamicConfigPage';
import { ServiceCatalogPage } from './pages/ServiceCatalogPage';
import { CustomersPage } from './pages/CustomersPage';
import { CustomAgreementsPage } from './pages/CustomAgreementsPage';
import { FleetPage, SuppliersPage } from './pages/SuppliersAndFleetPages';
import { useAdminAuthStore } from './store/authStore';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 20_000 } },
});

function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, isInitialized } = useAdminAuthStore();
  if (!isInitialized) {
    return <div className="p-12 text-center text-sm text-slate-500">Initializing Control Tower...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  const initialize = useAdminAuthStore((s) => s.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AdminLoginPage />} />
          <Route
            element={
              <AdminGuard>
                <AdminLayout />
              </AdminGuard>
            }
          >
            <Route path="/" element={<DashboardPage />} />
            <Route path="/bookings" element={<BookingsControlPage />} />
            <Route path="/society-plans" element={<SocietyPlansPage />} />
            <Route path="/b2b" element={<B2BManagementPage />} />
            <Route path="/dynamic-config" element={<DynamicConfigPage />} />
            <Route path="/services" element={<ServiceCatalogPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/agreements" element={<CustomAgreementsPage />} />
            <Route path="/cities" element={<CitiesPage />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/fleet" element={<FleetPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/coupons" element={<CouponsManagerPage />} />
            <Route path="/cms" element={<CmsManagerPage />} />
            <Route path="/finance" element={<FinancePage />} />
            <Route path="/subscriptions" element={<SubscriptionsPage />} />
            <Route path="/support-chat" element={<ChatSupportPage />} />
            <Route path="/support" element={<SupportAdminPage />} />
            <Route path="/admin-users" element={<AdminUsersPage />} />
            <Route path="/audit-logs" element={<AuditLogsPage />} />
            <Route path="/settings" element={<SettingsAdminPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
