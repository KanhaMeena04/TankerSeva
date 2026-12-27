import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BadgePercent,
  Bell,
  Building2,
  CalendarCheck2,
  ChevronDown,
  Crown,
  FileText,
  HelpCircle,
  Home,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { PERMISSIONS, type Permission } from '@tankerseva/shared-constants';
import { hasAdminPermission } from '../permissions/rbac';
import { useAdminAuthStore } from '../store/authStore';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
  section: 'Main' | 'Operations' | 'Finance & Growth' | 'Administration';
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    icon: Home,
    permission: PERMISSIONS.DASHBOARD_VIEW,
    section: 'Main',
  },
  {
    to: '/bookings',
    label: 'Bookings & Dispatch',
    icon: CalendarCheck2,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'Operations',
  },
  {
    to: '/b2b',
    label: 'B2B & Enterprise',
    icon: Building2,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'Operations',
  },
  {
    to: '/society-plans',
    label: 'Society Plans',
    icon: ShieldCheck,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'Operations',
  },
  {
    to: '/cities',
    label: 'Cities & Zones',
    icon: MapPin,
    permission: PERMISSIONS.CITIES_READ,
    section: 'Operations',
  },
  {
    to: '/suppliers',
    label: 'Suppliers & KYC',
    icon: UserCheck,
    permission: PERMISSIONS.SUPPLIERS_READ,
    section: 'Operations',
  },
  {
    to: '/customers',
    label: 'Customers',
    icon: Users,
    permission: PERMISSIONS.CUSTOMERS_READ,
    section: 'Operations',
  },
  {
    to: '/agreements',
    label: 'Custom Agreements',
    icon: FileText,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'Operations',
  },
  {
    to: '/fleet',
    label: 'Fleet Tankers',
    icon: Truck,
    permission: PERMISSIONS.FLEET_READ,
    section: 'Operations',
  },
  {
    to: '/dynamic-config',
    label: 'Commercial & Plans',
    icon: Crown,
    permission: PERMISSIONS.PRICING_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/services',
    label: 'Service Catalog',
    icon: LayoutGrid,
    permission: PERMISSIONS.PRICING_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/pricing',
    label: 'Pricing Rules',
    icon: Tag,
    permission: PERMISSIONS.PRICING_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/coupons',
    label: 'Coupons & Offers',
    icon: BadgePercent,
    permission: PERMISSIONS.PRICING_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/cms',
    label: 'Banners & CMS',
    icon: Megaphone,
    permission: PERMISSIONS.CMS_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/finance',
    label: 'Wallets & Settlements',
    icon: Wallet,
    permission: PERMISSIONS.SETTLEMENTS_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/subscriptions',
    label: 'Subscriptions',
    icon: Crown,
    permission: PERMISSIONS.SUBSCRIPTIONS_READ,
    section: 'Finance & Growth',
  },
  {
    to: '/support-chat',
    label: 'Chat Support',
    icon: MessageSquare,
    permission: PERMISSIONS.SUPPORT_READ,
    section: 'Administration',
  },
  {
    to: '/support',
    label: 'Support Tickets',
    icon: LifeBuoy,
    permission: PERMISSIONS.SUPPORT_READ,
    section: 'Administration',
  },
  {
    to: '/admin-users',
    label: 'Admin Users & RBAC',
    icon: ShieldCheck,
    permission: PERMISSIONS.ADMIN_USERS_MANAGE,
    section: 'Administration',
  },
  {
    to: '/audit-logs',
    label: 'Audit Logs',
    icon: ShieldAlert,
    permission: PERMISSIONS.AUDIT_LOGS_READ,
    section: 'Administration',
  },
  {
    to: '/settings',
    label: 'System Settings',
    icon: Settings,
    permission: PERMISSIONS.SETTINGS_WRITE,
    section: 'Administration',
  },
];

const SECTIONS: NavItem['section'][] = [
  'Main',
  'Operations',
  'Finance & Growth',
  'Administration',
];

export function AdminLayout() {
  const { user, logout } = useAdminAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => hasAdminPermission(user, item.permission)),
    [user]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim().toLowerCase();
    if (!q) return;
    const match = visibleNav.find((item) => item.label.toLowerCase().includes(q));
    if (match) {
      navigate(match.to);
      setQuickSearch('');
      searchInputRef.current?.blur();
    }
  };

  const initials = (user?.name || 'Admin')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F4F8F6] text-[#0F172A]">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#02261C]/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Fixed Dark Emerald Forest Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#02261C] text-emerald-50 shadow-xl transition-all duration-200 md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'md:w-20' : 'md:w-64'} w-64`}
      >
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#10A37F] to-[#065F46] shadow-sm">
              <Truck className="h-5 w-5 text-white" />
            </div>
            {(!collapsed || mobileOpen) && (
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[16px] font-extrabold tracking-tight text-white">
                  TankerSeva
                </div>
                <div className="truncate text-[11px] font-medium text-emerald-200/70">
                  Admin Portal
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-emerald-200/70 hover:bg-white/10 hover:text-white md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {SECTIONS.map((section) => {
            const items = visibleNav.filter((item) => item.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section}>
                {section !== 'Main' && (!collapsed || mobileOpen) && (
                  <div className="mb-1.5 px-3 text-[11px] font-medium text-emerald-200/50">
                    {section}
                  </div>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
                            isActive
                              ? 'bg-gradient-to-r from-[#0B7A54] to-[#16A34A] font-semibold text-white shadow-md shadow-black/20'
                              : 'text-emerald-50/80 hover:bg-white/10 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {(!collapsed || mobileOpen) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Sidebar Footer Logout */}
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-emerald-100/75 transition hover:bg-rose-500/20 hover:text-rose-200"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {(!collapsed || mobileOpen) && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div
        className={`flex min-h-screen flex-col transition-all duration-200 ${
          collapsed ? 'md:pl-20' : 'md:pl-64'
        }`}
      >
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E2EAE6] bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden rounded-xl p-2 text-slate-600 hover:bg-slate-100 md:inline-flex"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form
              onSubmit={handleQuickJump}
              className="relative hidden w-72 sm:block lg:w-96"
            >
              <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search bookings, customers, suppliers, tankers..."
                className="w-full rounded-full border border-[#DCE6E2] bg-[#F7FAF9] py-2 pl-10 pr-16 text-xs text-slate-700 placeholder:text-slate-400 focus:bg-white"
              />
              <span className="pointer-events-none absolute right-3 top-2 rounded-md border border-[#DCE6E2] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                Ctrl + K
              </span>
            </form>
          </div>

          {/* Right Header Controls */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/bookings"
              className="relative rounded-full p-2 text-slate-600 transition hover:bg-[#E8F6EE] hover:text-[#059669]"
              title="Live Bookings"
            >
              <Bell className="h-5 w-5" />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
            </Link>
            <Link
              to="/support"
              className="hidden rounded-full p-2 text-slate-600 transition hover:bg-[#E8F6EE] hover:text-[#059669] sm:inline-flex"
              title="Support & Help"
            >
              <HelpCircle className="h-5 w-5" />
            </Link>

            {user && (
              <div className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#064E3B] to-[#16A34A] text-xs font-extrabold text-white shadow-sm">
                  {initials}
                </div>
                <div className="hidden text-left sm:block">
                  <div className="text-xs font-bold leading-tight text-[#0F172A]">
                    {user.name}
                  </div>
                  <div className="text-[11px] font-medium capitalize text-slate-500">
                    {user.role.replace(/_/g, ' ').toLowerCase()}
                  </div>
                </div>
                <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
              </div>
            )}
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
