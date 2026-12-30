import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  HelpCircle,
  Home,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  PhoneCall,
  ShieldCheck,
  Tag,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

export function MainLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedCityId, setSelectedCityId] = useState<string>(() => {
    try {
      return localStorage.getItem('ts_web_selected_city_id') || '';
    } catch {
      return '';
    }
  });
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleCityChange = (id: string) => {
    setSelectedCityId(id);
    try {
      if (id) localStorage.setItem('ts_web_selected_city_id', id);
      else localStorage.removeItem('ts_web_selected_city_id');
    } catch {
      // ignore storage errors
    }
  };

  const { data: citiesRes } = useQuery({
    queryKey: ['public-cities-nav'],
    queryFn: () => api.cities.listPublic(),
    staleTime: 5 * 60 * 1000,
    retry: 3,
    retryDelay: 2000,
    refetchOnWindowFocus: true,
  });

  const { data: catalogRes } = useQuery({
    queryKey: ['public-catalog-nav'],
    queryFn: () => api.pricing.getCatalog(),
    staleTime: 5 * 60 * 1000,
  });

  const cities = citiesRes?.data ?? [];
  const feesSummary = catalogRes?.data?.feesSummary;
  const rawPhone = feesSummary?.supportPhone || '+91 6264601696';
  const supportPhone = rawPhone.includes('1800-102-8265') ? '+91 6264601696' : rawPhone;
  const rawWa = (feesSummary?.whatsappNumber || '916264601696').replace(/\D/g, '');
  const whatsappNumber = rawWa === '9118001028265' ? '916264601696' : rawWa;
  const dynamicTankers = catalogRes?.data?.tankers ?? [];

  const navLinks = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/pricing', label: 'Pricing', icon: Tag },
    { to: '/societies', label: 'Societies', icon: Building2 },
    { to: '/suppliers', label: 'Suppliers', icon: Truck },
    { to: '/book', label: 'Book Tanker', icon: Calendar },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F6E9C8] text-[#0F2752]">
      {/* Main Sticky Navbar (Golden Yellow App Theme) */}
      <header className="sticky top-0 z-40 border-b border-[#0F2752]/60 bg-[#F6E9C8]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-2.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center">
            <img
              src="/logo.png"
              alt="TankerSeva"
              className="h-14 sm:h-16 w-auto object-contain mix-blend-multiply"
            />
          </Link>

          <nav className="hidden items-center gap-2 lg:flex">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-[#0F2752] text-white shadow-sm'
                        : 'text-[#0F2752]/85 hover:bg-white/60 hover:text-[#0F2752]'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E5D2A4] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#0F2752] shadow-sm">
              <MapPin className="h-3.5 w-3.5 text-[#0F2752]" />
              <select
                value={selectedCityId}
                onChange={(e) => handleCityChange(e.target.value)}
                className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none"
              >
                <option value="">Select Location</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-[#F6E9C8]"
                >
                  <User className="h-4 w-4 text-[#0F2752]" />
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
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Login
              </Link>
            )}

            <Link
              to="/book"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2752] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0F2752]"
            >
              Book Now →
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
                      isActive ? 'bg-[#E5D2A4]/60 text-[#0F2752]' : 'text-slate-700 hover:bg-[#F6E9C8]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to={user ? '/bookings' : '/login'}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-[#F6E9C8]"
              >
                <Navigation className="h-4 w-4 text-[#0F2752]" />
                Track order
              </Link>
              <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#0F2752]" />
                <select
                  value={selectedCityId}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="w-full bg-transparent text-sm font-semibold text-slate-800 focus:outline-none"
                >
                  <option value="">Select Location</option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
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
                  className="flex-1 rounded-lg bg-[#0F2752] py-2.5 text-center text-sm font-semibold text-white"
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
      {/* <footer className="relative z-10 border-t border-[#E5D2A4] bg-[#F6E9C8] text-slate-700">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-5 lg:px-8">
          <div>
            <div className="flex items-center">
              <img
                src="/logo.png"
                alt="TankerSeva"
                className="h-14 w-auto object-contain mix-blend-multiply"
              />
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Multi-city on-demand and scheduled water tanker marketplace with verified suppliers,
              measured capacities, fixed pricing, and live GPS tracking.
            </p>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-3 py-1.5 text-xs font-semibold text-[#0F2752]">
              <ShieldCheck className="h-4 w-4" /> Verified Fleet &amp; Gate PIN Delivery
            </div>
          </div>

          <div>
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#0F2752]">
              <Building2 className="h-4 w-4 text-[#0F2752]" /> Marketplace
            </h4>
            <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-slate-700">
              <li><Link to="/book" className="hover:text-[#0F2752]">Book a Tanker</Link></li>
              <li><Link to="/pricing" className="hover:text-[#0F2752]">Transparent Pricing</Link></li>
              <li><Link to="/societies" className="hover:text-[#0F2752]">For Housing Societies</Link></li>
              <li><Link to="/suppliers?register=1" className="hover:text-[#0F2752]">Apply as Supplier</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#0F2752]">
              <Truck className="h-4 w-4 text-[#0F2752]" /> Tanker Capacities
            </h4>
            <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-slate-700">
              {(dynamicTankers.length > 0
                ? dynamicTankers.map((t) => ({
                    to: `/book?capacity=${t.capacityLiters}`,
                    label: `${t.capacityLiters.toLocaleString('en-IN')} L${t.supportsHalfTanker ? ' (Half / Full)' : ''}`,
                  }))
                : [
                    { to: '/book?capacity=3000', label: '3,000 L' },
                    { to: '/book?capacity=6000', label: '6,000 L (Half / Full)' },
                    { to: '/book?capacity=10000', label: '10,000 L (Half / Full)' },
                  ]
              ).map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="hover:text-[#0D4A33]">{item.label}</Link>
                </li>
              ))}
              <li><Link to="/bookings" className="hover:text-[#0D4A33]">Track Order &amp; Live GPS</Link></li>
              <li><Link to="/payments" className="hover:text-[#0D4A33]">Payments &amp; Receipts</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#0F2752]">
              <HelpCircle className="h-4 w-4 text-[#0F2752]" /> Policies &amp; Support
            </h4>
            <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-slate-700">
              <li><Link to="/faqs" className="hover:text-[#0D4A33]">FAQs</Link></li>
              <li><Link to="/contact" className="hover:text-[#0D4A33]">Contact Support</Link></li>
              <li><a href="https://www.4oclocktechnologies.in/tankerseva/terms" target="_blank" rel="noreferrer" className="hover:text-[#0D4A33]">Terms &amp; Conditions</a></li>
              <li><a href="https://www.4oclocktechnologies.in/tankerseva/privacy" target="_blank" rel="noreferrer" className="hover:text-[#0D4A33]">Privacy Policy</a></li>
              <li><a href="https://www.4oclocktechnologies.in/tankerseva/delete-account" target="_blank" rel="noreferrer" className="hover:text-[#0D4A33]">Account Deletion</a></li>
              <li><Link to="/refund-policy" className="hover:text-[#0D4A33]">Refund &amp; Cancellation</Link></li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E5D2A4] bg-white/80 p-4 shadow-sm">
            <h4 className="text-sm font-extrabold text-[#0F2752]">Get in Touch</h4>
            <a
              href={`tel:${supportPhone.replace(/\s+/g, '')}`}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#EFE0B8] px-3 py-2 text-xs font-bold text-[#0F2752] transition hover:bg-[#c5eee7]"
            >
              <PhoneCall className="h-3.5 w-3.5" /> {supportPhone}
            </a>
            <h5 className="mt-4 text-xs font-bold text-[#0F2752]">Get the App</h5>
            <div className="mt-2">
              <a
                href="https://play.google.com/store"
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-slate-50"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M3.6 2.3c-.4.4-.6 1-.6 1.7v16c0 .7.2 1.3.6 1.7l.1.1 9-9v-.2l-9-9-.1.1z" />
                  <path fill="#34A853" d="M15.7 15.1l-3-3v-.2l3-3 .1.1 3.5 2c1 .6 1 1.5 0 2.1l-3.5 2-.1-.1z" />
                  <path fill="#FBBC05" d="M15.8 15l-3.1-3.1-9.1 9.1c.3.4.9.4 1.6 0l10.6-6z" />
                  <path fill="#EA4335" d="M15.8 9L5.2 3c-.7-.4-1.3-.4-1.6 0l9.1 9.1 3.1-3.1z" />
                </svg>
                <span>Get it on Google Play</span>
              </a>
            </div>
          </div>
        </div>

        <div className="bg-[#0F2752] py-4 text-center text-xs text-white/90">
          © {new Date().getFullYear()} TankerSeva. Supported &amp; Powered by 4Oclock Technologies.
        </div>
      </footer> */}


<footer className="relative z-10 border-t border-[#E5D2A4] bg-[#F6E9C8] text-slate-700">
  <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">

    {/* Logo & Description */}
    <div>
      <div className="flex items-center">
        <img
          src="/logo.png"
          alt="TankerSeva"
          className="h-14 w-auto object-contain mix-blend-multiply"
        />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-600">
        Multi-city on-demand and scheduled water tanker marketplace with verified suppliers,
        measured capacities, fixed pricing, and live GPS tracking.
      </p>

      <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-3 py-1.5 text-xs font-semibold text-[#0F2752]">
        <ShieldCheck className="h-4 w-4" />
        Verified Fleet &amp; Gate PIN Delivery
      </div>
    </div>

    {/* Tanker Capacities & Policies - Mobile Side by Side */}
    <div className="col-span-1 grid grid-cols-2 gap-4 sm:gap-6 md:col-span-2 lg:col-span-2">

      {/* Tanker Capacities */}
      <div>
        <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#0F2752]">
          <Truck className="h-4 w-4 shrink-0 text-[#0F2752]" />
          Tanker Capacities
        </h4>

        <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-slate-700">

          {(dynamicTankers.length > 0
            ? dynamicTankers.map((t) => ({
                to: `/book?capacity=${t.capacityLiters}`,
                label: `${t.capacityLiters.toLocaleString('en-IN')} L${t.supportsHalfTanker ? ' (Half / Full)' : ''}`,
              }))
            : [
                { to: '/book?capacity=3000', label: '3,000 L' },
                { to: '/book?capacity=6000', label: '6,000 L (Half / Full)' },
                { to: '/book?capacity=10000', label: '10,000 L (Half / Full)' },
              ]
          ).map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="hover:text-[#0D4A33]">
                {item.label}
              </Link>
            </li>
          ))}

          <li>
            <Link to="/bookings" className="hover:text-[#0D4A33]">
              Track Order &amp; Live GPS
            </Link>
          </li>

          <li>
            <Link to="/payments" className="hover:text-[#0D4A33]">
              Payments &amp; Receipts
            </Link>
          </li>

          {/* Marketplace Links Added Here */}
          <li>
            <Link to="/book" className="hover:text-[#0F2752]">
              Book a Tanker
            </Link>
          </li>

          <li>
            <Link to="/pricing" className="hover:text-[#0F2752]">
              Transparent Pricing
            </Link>
          </li>

          <li>
            <Link to="/societies" className="hover:text-[#0F2752]">
              For Housing Societies
            </Link>
          </li>

          <li>
            <Link to="/suppliers?register=1" className="hover:text-[#0F2752]">
              Apply as Supplier
            </Link>
          </li>

        </ul>
      </div>

      {/* Policies & Support */}
      <div>
        <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#0F2752]">
          <HelpCircle className="h-4 w-4 shrink-0 text-[#0F2752]" />
          Policies &amp; Support
        </h4>

        <ul className="mt-3.5 space-y-2.5 text-xs font-medium text-slate-700">

          <li>
            <Link to="/faqs" className="hover:text-[#0D4A33]">
              FAQs
            </Link>
          </li>

          <li>
            <Link to="/contact" className="hover:text-[#0D4A33]">
              Contact Support
            </Link>
          </li>

          <li>
            <a
              href="https://www.4oclocktechnologies.in/tankerseva/terms"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0D4A33]"
            >
              Terms &amp; Conditions
            </a>
          </li>

          <li>
            <a
              href="https://www.4oclocktechnologies.in/tankerseva/privacy"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0D4A33]"
            >
              Privacy Policy
            </a>
          </li>

          <li>
            <a
              href="https://www.4oclocktechnologies.in/tankerseva/delete-account"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#0D4A33]"
            >
              Account Deletion
            </a>
          </li>

          <li>
            <Link to="/refund-policy" className="hover:text-[#0D4A33]">
              Refund &amp; Cancellation
            </Link>
          </li>

        </ul>
      </div>

    </div>

   
{/* Get in Touch */}
<div className=" bg-[#F6E9C8] p-4">

  <h4 className="text-sm font-extrabold text-[#0F2752]">
    Get in Touch
  </h4>

  <a
    href={`tel:${supportPhone.replace(/\s+/g, '')}`}
    className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-700 transition hover:text-[#0F2752]"
  >
    <PhoneCall className="h-4 w-4 shrink-0 text-[#0F2752]" />
    {supportPhone}
  </a>

  <div className="mt-4  pt-3">
    <h5 className="text-xs font-bold text-[#0F2752]">
      Get the App
    </h5>

    <a
      href="https://play.google.com/store"
      target="_blank"
      rel="noreferrer"
      className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-700 transition hover:text-[#0F2752]"
    >
      <svg
        className="h-5 w-5 shrink-0"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill="#4285F4"
          d="M3.6 2.3c-.4.4-.6 1-.6 1.7v16c0 .7.2 1.3.6 1.7l.1.1 9-9v-.2l-9-9-.1.1z"
        />
        <path
          fill="#34A853"
          d="M15.7 15.1l-3-3v-.2l3-3 .1.1 3.5 2c1 .6 1 1.5 0 2.1l-3.5 2-.1-.1z"
        />
        <path
          fill="#FBBC05"
          d="M15.8 15l-3.1-3.1-9.1 9.1c.3.4.9.4 1.6 0l10.6-6z"
        />
        <path
          fill="#EA4335"
          d="M15.8 9L5.2 3c-.7-.4-1.3-.4-1.6 0l9.1 9.1 3.1-3.1z"
        />
      </svg>

      <span>Get it on Google Play</span>
    </a>
  </div>

</div>


  </div>

  {/* Copyright */}
  <div className="bg-[#0F2752] py-4 text-center text-xs text-white/90">
    © {new Date().getFullYear()} TankerSeva. Supported &amp; Powered by 4Oclock Technologies.
  </div>

</footer>

    </div>
  );
}
