import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { MainLayout } from './layouts/MainLayout';
import { BookingPage } from './pages/BookingPage';
import {
  BookingDetailsPage,
  CustomerDashboardPage,
  MyBookingsPage,
} from './pages/DashboardAndBookingsPages';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import {
  PricingShowcasePage,
  SocietiesPage,
  SuppliersLandingPage,
} from './pages/MarketplaceInfoPages';
import {
  AboutPage,
  ContactSupportPage,
  FaqsPage,
  PolicyPage,
  ServicesPage,
} from './pages/StaticAndSupportPages';
import { LiveTrackingPage, PaymentsPage, ProfilePage } from './pages/TrackingAndPaymentsPages';
import { BusinessWaterPage, CustomerSubscriptionsPage } from './pages/SubscriptionsAndB2BPage';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="p-12 text-center text-sm text-slate-400">Loading session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/pricing" element={<PricingShowcasePage />} />
              <Route path="/societies" element={<SocietiesPage />} />
              <Route path="/suppliers" element={<SuppliersLandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/book" element={<BookingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/faqs" element={<FaqsPage />} />
              <Route path="/contact" element={<ContactSupportPage />} />
              <Route
                path="/terms"
                element={
                  <PolicyPage
                    title="Terms and Conditions"
                    content="TankerSeva facilitates bookings between customers and verified water tanker suppliers. All deliveries are verified via 4-digit OTP and subject to city-specific service availability and slot rules."
                  />
                }
              />
              <Route
                path="/privacy"
                element={
                  <PolicyPage
                    title="Privacy Policy"
                    content="Customer contact details, addresses, and location coordinates are used solely to fulfill bookings, dispatch tankers, and provide live GPS tracking during active trips."
                  />
                }
              />
              <Route
                path="/refund-policy"
                element={
                  <PolicyPage
                    title="Refund and Cancellation Policy"
                    content="Advance payments for bookings cancelled prior to supplier dispatch or when no eligible supplier is found are eligible for full refund to the original payment method."
                  />
                }
              />
              <Route path="/dashboard" element={<ProtectedRoute><CustomerDashboardPage /></ProtectedRoute>} />
              <Route path="/bookings" element={<ProtectedRoute><MyBookingsPage /></ProtectedRoute>} />
              <Route path="/bookings/:id" element={<ProtectedRoute><BookingDetailsPage /></ProtectedRoute>} />
              <Route path="/tracking/:id" element={<ProtectedRoute><LiveTrackingPage /></ProtectedRoute>} />
              <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/subscriptions" element={<ProtectedRoute><CustomerSubscriptionsPage /></ProtectedRoute>} />
              <Route path="/business" element={<ProtectedRoute><BusinessWaterPage /></ProtectedRoute>} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
export default App;
