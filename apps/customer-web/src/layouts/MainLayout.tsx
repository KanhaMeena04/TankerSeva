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

  const cities = citiesRes?.data ?? [];
  const primaryCity = cities[0]?.name || 'Hyderabad';
  const extraCitiesCount = Math.max(0, cities.length - 1);

  const navLinks = [
    { to: '/pricing', label: 'Pricing' },
    { to: '/societies', label: 'Societies' },
    { to: '/suppliers', label: 'Suppliers' },
    { to: '/book', label: 'Book Tanker' },
    { to: '/faqs', label: 'FAQs' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F4EF] text-[#100C0D]">
      {/* Top Utility Bar */}
      <div className="bg-[#100C0D] text-xs text-slate-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#CC8B65]" />
              <span>
                Serving <strong className="font-semibold text-white">{primaryCity}</strong>
                {extraCitiesCount > 0
                  ? ` · ${extraCitiesCount} more ${extraCitiesCount === 1 ? 'city' : 'cities'} live`
                  : ' · Multi-city service'}
              </span>
            </span>
            <span className="hidden text-slate-600 sm:inline">|</span>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <Clock className="h-3.5 w-3.5 text-[#CC8B65]" />
              <span>Deliveries 6 AM – 11 PM, 7 days a week</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="tel:+9118001028265"
              className="inline-flex items-center gap-1.5 font-medium text-white hover:text-[#CC8B65]"
            >
              <PhoneCall className="h-3.5 w-3.5 text-[#CC8B65]" />
              <span>+91 1800-102-8265</span>
            </a>
            <a
              href="https://wa.me/9118001028265?text=Hi%20TankerSeva%2C%20I%20want%20to%20book%20a%20water%20tanker"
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
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="TankerSeva"
              className="h-10 w-10 rounded-xl object-contain shadow-sm"
            />
            <div>
              <span className="text-xl font-extrabold tracking-tight text-[#100C0D]">
                TankerSeva
              </span>
              <span className="block text-[11px] font-medium text-[#CC8B65]">
                Verified Water Tankers
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 lg:flex">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-sm font-medium transition ${
                    isActive
                      ? 'font-semibold text-[#013328]'
                      : 'text-slate-600 hover:text-[#013328]'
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
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-[#013328]"
            >
              <Navigation className="h-4 w-4 text-[#013328]" />
              Track order
            </Link>

            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-[#F7F4EF]"
                >
                  <User className="h-4 w-4 text-[#013328]" />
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
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-[#F7F4EF]"
              >
                Login
              </Link>
            )}

            <Link
              to="/book"
              className="rounded-lg bg-[#013328] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#024738]"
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
                      isActive ? 'bg-[#E3DCD2]/60 text-[#013328]' : 'text-slate-700 hover:bg-[#F7F4EF]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to={user ? '/bookings' : '/login'}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-[#F7F4EF]"
              >
                <Navigation className="h-4 w-4 text-[#013328]" />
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
                  className="flex-1 rounded-lg bg-[#013328] py-2.5 text-center text-sm font-semibold text-white"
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
        href="https://wa.me/9118001028265?text=Hi%20TankerSeva%2C%20I%20need%20help%20booking%20a%20water%20tanker"
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 hover:bg-[#1ebe5d]"
      >
        <MessageCircle className="h-6 w-6" />
      </a>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-[#100C0D] text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4 lg:px-8">
          <div>
            <div className="flex items-center gap-2.5 text-white">
              <img
                src="/logo.png"
                alt="TankerSeva"
                className="h-9 w-9 rounded-lg object-contain bg-white/95 p-0.5"
              />
              <span className="text-lg font-bold">TankerSeva</span>
            </div>
            <p className="mt-3 text-sm text-slate-400">
              Multi-city on-demand and scheduled water tanker marketplace with verified suppliers,
              food-grade separation, fixed pricing, and live GPS tracking.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="h-4 w-4" /> BIS-Aligned Source & Fleet Checks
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
            <h4 className="text-sm font-semibold text-white">Water Categories</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/drinking-water" className="hover:text-white">Drinking Water Tankers</Link></li>
              <li><Link to="/non-drinking-water" className="hover:text-white">Non-Drinking & Construction</Link></li>
              <li><Link to="/bookings" className="hover:text-white">Track Order & Live GPS</Link></li>
              <li><Link to="/payments" className="hover:text-white">Payments & Receipts</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white">Policies & Support</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li><Link to="/faqs" className="hover:text-white">FAQs</Link></li>
              <li><Link to="/contact" className="hover:text-white">Contact Support</Link></li>
              <li><Link to="/terms" className="hover:text-white">Terms & Conditions</Link></li>
              <li><Link to="/privacy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link to="/refund-policy" className="hover:text-white">Refund & Cancellation</Link></li>
              <li className="flex items-center gap-1.5 pt-1 text-[#CC8B65]">
                <PhoneCall className="h-4 w-4" /> +91 1800-102-8265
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
