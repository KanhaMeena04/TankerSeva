import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  PhoneCall,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

export function MainLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const { data: citiesRes } = useQuery({
    queryKey: ['public-cities-nav'],
    queryFn: () => api.cities.listPublic(),
    staleTime: 5 * 60 * 1000,
  });

  const { data: catalogRes } = useQuery({
    queryKey: ['public-catalog-nav'],
    queryFn: () => api.pricing.getCatalog(),
    staleTime: 5 * 60 * 1000,
  });

  const cities = citiesRes?.data ?? [];
  const primaryCity = cities[0]?.name || 'Jaipur';
  const extraCitiesCount = Math.max(0, cities.length - 1);
  const feesSummary = catalogRes?.data?.feesSummary;
  const supportPhone = feesSummary?.supportPhone || '+91 1800-102-8265';
  const whatsappNumber = (feesSummary?.whatsappNumber || '9118001028265').replace(/\D/g, '');
  const serviceHoursLabel = feesSummary?.serviceHoursLabel || 'Deliveries 6 AM – 11 PM, 7 days a week';
  const dynamicTankers = catalogRes?.data?.tankers ?? [];

  const navLinks = [
    { to: '/pricing', label: 'Pricing' },
    { to: '/societies', label: 'Societies' },
    { to: '/suppliers', label: 'Suppliers' },
    { to: '/book', label: 'Book Tanker' },
    { to: '/faqs', label: 'FAQs' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F2FAFD] text-[#123456]">
      {/* Top Utility Bar */}
      <div className="bg-[#123456] text-xs text-slate-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#0878C9]" />
              <span>
                Serving <strong className="font-semibold text-white">{primaryCity}</strong>
                {extraCitiesCount > 0
                  ? ` · ${extraCitiesCount} more ${extraCitiesCount === 1 ? 'city' : 'cities'} live`
                  : ' · Multi-city service'}
              </span>
            </span>
            <span className="hidden text-slate-600 sm:inline">|</span>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <Clock className="h-3.5 w-3.5 text-[#0878C9]" />
              <span>{serviceHoursLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href={`tel:${supportPhone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 font-medium text-white hover:text-[#0878C9]"
            >
              <PhoneCall className="h-3.5 w-3.5 text-[#0878C9]" />
              <span>{supportPhone}</span>
            </a>
            <a
              href={`https://wa.me/${whatsappNumber}?text=Hi%20TankerSeva%2C%20I%20want%20to%20book%20a%20water%20tanker`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-emerald-300 hover:text-emerald-200"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center">
            <img
              src="/logo.png"
              alt="TankerSeva"
              className="h-12 sm:h-14 w-auto object-contain"
            />
          </Link>

          <nav className="hidden items-center gap-7 lg:flex">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-sm font-medium transition ${
                    isActive
                      ? 'font-semibold text-[#0878C9]'
                      : 'text-slate-600 hover:text-[#0878C9]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <Link
              to={user ? '/bookings' : '/login'}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0878C9]"
            >
              <Navigation className="h-4 w-4 text-[#0878C9]" />
              Track order
            </Link>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-[#F2FAFD]"
                >
                  <User className="h-4 w-4 text-[#0878C9]" />
                  {user.name.split(' ')[0]}
                </Link>
                <button
                  onClick={async () => {
                    await logout();
                    navigate('/');
                  }}
                  className="rounded-lg px-2.5 py-2 text-sm font-medium text-slate-500 hover:text-slate-800"
                >
                  Logout
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-[#F2FAFD]"
              >
                Login
              </Link>
            )}

            <Link
              to="/book"
              className="rounded-lg bg-[#0878C9] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#024738]"
            >
              Book now
            </Link>
          </div>

          <button
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-2">
              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-[#D9E8EF]/60 text-[#0878C9]' : 'text-slate-700 hover:bg-[#F2FAFD]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to={user ? '/bookings' : '/login'}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-[#F2FAFD]"
              >
                <Navigation className="h-4 w-4 text-[#0878C9]" />
                Track order
              </Link>
              <div className="mt-2 flex gap-2 border-t border-slate-100 pt-3">
                <Link
                  to={user ? '/dashboard' : '/login'}
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg border border-slate-300 py-2.5 text-center text-sm font-medium text-slate-700"
                >
                  {user ? 'Dashboard' : 'Login / Register'}
                </Link>
                <Link
                  to="/book"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-lg bg-[#0878C9] py-2.5 text-center text-sm font-semibold text-white"
                >
                  Book now
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Floating WhatsApp Quick-Help Button */}
      <a
        href={`https://wa.me/${whatsappNumber}?text=Hi%20TankerSeva%2C%20I%20need%20help%20booking%20a%20water%20tanker`}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 hover:bg-[#1ebe5d]"
      >
        <MessageCircle className="h-6 w-6" />
      </a>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-[#123456] text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
          <div>
            <div className="flex items-center">
              <img
                src="/logo.png"
                alt="TankerSeva"
                className="h-14 w-auto rounded-xl bg-white px-3 py-1.5 object-contain"
              />
            </div>
            <p className="mt-3 text-sm text-slate-400">
              Multi-city on-demand and scheduled water tanker marketplace with verified suppliers,
              measured capacities, fixed pricing, and live GPS tracking.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="h-4 w-4" /> Verified Fleet &amp; Gate PIN Delivery
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Marketplace</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/book" className="hover:text-white">Book a Tanker</Link></li>
              <li><Link to="/pricing" className="hover:text-white">Transparent Pricing</Link></li>
              <li><Link to="/societies" className="hover:text-white">For Housing Societies</Link></li>
              <li><Link to="/suppliers" className="hover:text-white">Partner as a Supplier</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Tanker Capacities</h4>
            <ul className="mt-3 space-y-2 text-sm">
              {(dynamicTankers.length > 0
                ? dynamicTankers.map((t) => ({
                    to: `/book?capacity=${t.capacityLiters}`,
                    label: `${t.capacityLiters.toLocaleString('en-IN')} L${t.supportsHalfTanker ? ' (Half / Full)' : ''}`,
                  }))
                : [
                    { to: '/book?capacity=3000', label: '3,000 L Tanker' },
                    { to: '/book?capacity=6000', label: '6,000 L (Half / Full)' },
                    { to: '/book?capacity=10000', label: '10,000 L (Half / Full)' },
                  ]
              ).map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="hover:text-white">{item.label}</Link>
                </li>
              ))}
              <li><Link to="/bookings" className="hover:text-white">Track Order &amp; Live GPS</Link></li>
              <li><Link to="/payments" className="hover:text-white">Payments &amp; Receipts</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Policies &amp; Support</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/faqs" className="hover:text-white">FAQs</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact Support</Link></li>
              <li><a href="https://www.4oclocktechnologies.in/tankerseva/terms" target="_blank" rel="noreferrer" className="hover:text-white">Terms &amp; Conditions</a></li>
              <li><a href="https://www.4oclocktechnologies.in/tankerseva/privacy" target="_blank" rel="noreferrer" className="hover:text-white">Privacy Policy</a></li>
              <li><a href="https://www.4oclocktechnologies.in/tankerseva/delete-account" target="_blank" rel="noreferrer" className="hover:text-white">Account Deletion</a></li>
              <li><Link to="/refund-policy" className="hover:text-white">Refund &amp; Cancellation</Link></li>
              <li className="flex items-center gap-1.5 pt-1 text-[#0878C9]">
                <PhoneCall className="h-4 w-4" /> {supportPhone}
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} TankerSeva Marketplace. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
