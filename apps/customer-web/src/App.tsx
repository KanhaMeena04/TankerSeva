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
                    content={`Welcome to TankerSeva (operated by 4 O'Clock Technologies, https://www.4oclocktechnologies.in). By accessing or using the TankerSeva Customer App, Partner App, or Website, you agree to these Terms and Conditions.

1. Service Scope: TankerSeva is a technology marketplace connecting residential, society, and corporate customers with verified water tanker suppliers. All deliveries are verified via a 4-digit Delivery/Gate OTP.
2. Bookings & Slots: Customers may book Instant, Scheduled, Recurring Subscription, or B2B Contract deliveries subject to city/zone availability.
3. Pricing & Payments: Upfront pricing includes base tanker charges, delivery fees, applicable GST, and platform fees. Advance payments are processed securely via Cashfree.
4. Cancellations & Refunds: Cancellations made prior to supplier dispatch or when no supplier is allocated are eligible for a full refund to the original payment method within 5-7 business days.
5. Prohibited Use: Users must provide accurate delivery addresses and contact numbers. Fraudulent bookings or misuse of partner/driver contact details may result in account suspension.
6. Contact: For support or disputes, reach out via the Help & Support section in the app or at https://www.4oclocktechnologies.in.`}
                  />
                }
              />
              <Route
                path="/privacy"
                element={
                  <PolicyPage
                    title="Privacy Policy"
                    content={`4 O'Clock Technologies ("TankerSeva", "we", "our") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, and safeguard your data on the TankerSeva Customer App, Supplier/Partner App, and Website.

1. Information We Collect:
- Account & Identity Data: Name, mobile number (for OTP authentication), email, and (for Partners/Drivers) KYC documents such as Aadhaar, PAN, and vehicle RC.
- Location Data: Precise/approximate GPS location to detect serviceable zones, pin delivery addresses, and provide live tanker tracking during active trips.
- Camera & Storage: Used only when Partners/Drivers upload KYC documents, tanker photos, or delivery proof photos.
- Payment Data: Processed securely via Cashfree; TankerSeva does not store your card/UPI credentials.

2. How We Use Your Data:
- To process and dispatch water tanker bookings, subscriptions, and B2B contracts.
- To send booking updates, OTPs, and push notifications via Firebase Cloud Messaging (FCM).
- To prevent fraud and enforce role-based access (drivers only see permitted delivery details).

3. Data Sharing & Security: We never sell your personal data. Delivery address and contact details are shared only with the assigned supplier/driver for order fulfillment. Sensitive KYC numbers are encrypted at rest.

4. Account & Data Deletion: You may request account deletion anytime from the Profile/Settings screen or by contacting us at https://www.4oclocktechnologies.in.`}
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
