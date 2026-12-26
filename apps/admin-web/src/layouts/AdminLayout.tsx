import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BadgePercent,
  Bell,
  Building2,
  ClipboardList,
  FileText,
  Crown,
  Home,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Truck,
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
  section: 'MAIN' | 'OPERATIONS' | 'FINANCE & GROWTH' | 'ADMINISTRATION';
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Control Tower',
    icon: LayoutDashboard,
    permission: PERMISSIONS.DASHBOARD_VIEW,
    section: 'MAIN',
  },
  {
    to: '/bookings',
    label: 'Bookings & Dispatch',
    icon: ClipboardList,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/b2b',
    label: 'B2B & Enterprise',
    icon: Building2,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/dynamic-config',
    label: 'Commercial & Plans',
    icon: Crown,
    permission: PERMISSIONS.PRICING_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/society-plans',
    label: 'Society Plans',
    icon: ShieldCheck,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/cities',
    label: 'Cities & Zones',
    icon: Building2,
    permission: PERMISSIONS.CITIES_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/suppliers',
    label: 'Suppliers & KYC',
    icon: Users,
    permission: PERMISSIONS.SUPPLIERS_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/customers',
    label: 'Customers',
    icon: Users,
    permission: PERMISSIONS.CUSTOMERS_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/agreements',
    label: 'Custom Agreements',
    icon: FileText,
    permission: PERMISSIONS.BOOKINGS_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/fleet',
    label: 'Fleet Tankers',
    icon: Truck,
    permission: PERMISSIONS.FLEET_READ,
    section: 'OPERATIONS',
  },
  {
    to: '/pricing',
    label: 'Pricing Rules',
    icon: Tag,
    permission: PERMISSIONS.PRICING_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/coupons',
    label: 'Coupons & Offers',
    icon: BadgePercent,
    permission: PERMISSIONS.PRICING_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/cms',
    label: 'Banners & CMS',
    icon: Megaphone,
    permission: PERMISSIONS.CMS_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/finance',
    label: 'Wallets & Settlements',
    icon: Wallet,
    permission: PERMISSIONS.SETTLEMENTS_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/subscriptions',
    label: 'Subscriptions',
    icon: Crown,
    permission: PERMISSIONS.SUBSCRIPTIONS_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/customers',
    label: 'Customers',
    icon: IndianRupee,
    permission: PERMISSIONS.CUSTOMERS_READ,
    section: 'FINANCE & GROWTH',
  },
  {
    to: '/support',
    label: 'Support Tickets',
    icon: LifeBuoy,
    permission: PERMISSIONS.SUPPORT_READ,
    section: 'ADMINISTRATION',
  },
  {
    to: '/admin-users',
    label: 'Admin Users & RBAC',
    icon: ShieldCheck,
    permission: PERMISSIONS.ADMIN_USERS_MANAGE,
    section: 'ADMINISTRATION',
  },
  {
    to: '/audit-logs',
    label: 'Audit Logs',
    icon: ShieldAlert,
    permission: PERMISSIONS.AUDIT_LOGS_READ,
    section: 'ADMINISTRATION',
  },
  {
    to: '/settings',
    label: 'System Settings',
    icon: Settings,
    permission: PERMISSIONS.SETTINGS_WRITE,
    section: 'ADMINISTRATION',
  },
];

const SECTIONS: NavItem['section'][] = ['MAIN', 'OPERATIONS', 'FINANCE & GROWTH', 'ADMINISTRATION'];

export function AdminLayout() {
  const { user, logout } = useAdminAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => hasAdminPermission(user, item.permission)),
    [user]
  );

  const currentTitle =
    visibleNav.find((item) => item.to === location.pathname)?.label ?? 'Control Tower';

  const handleQuickJump = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim().toLowerCase();
    if (!q) return;
    const match = visibleNav.find((item) => item.label.toLowerCase().includes(q));
    if (match) {
      navigate(match.to);
      setQuickSearch('');
    }
  };

  const initials = (user?.name || 'Admin')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#F2FAFD] text-[#123456]">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#123456]/40 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Fixed Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200/80 bg-white shadow-[2px_0_16px_rgba(15,23,42,0.03)] transition-all duration-200 md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'md:w-20' : 'md:w-64'} w-64`}
      >
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4">
          <Link to="/" className="flex items-center overflow-hidden">
            <img
              src="/logo.png"
              alt="TankerSeva"
              className={
                collapsed && !mobileOpen
                  ? 'h-9 w-9 shrink-0 object-contain'
                  : 'h-12 w-auto max-w-[175px] object-contain'
              }
            />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {SECTIONS.map((section) => {
            const items = visibleNav.filter((item) => item.section === section);
            if (items.length === 0) return null;
            return (
              <div key={section}>
                {(!collapsed || mobileOpen) && (
                  <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {section}
                  </div>
                )}
                <div className="space-y-1">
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
                          `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all ${
                            isActive
                              ? 'bg-gradient-to-r from-[#0878C9] to-[#0878C9] text-white shadow-sm shadow-[#0878C9]/20'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-[#123456]'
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
        <div className="border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {(!collapsed || mobileOpen) && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper (offset by fixed sidebar width on desktop) */}
      <div
        className={`flex min-h-screen flex-col transition-all duration-200 ${
          collapsed ? 'md:pl-20' : 'md:pl-64'
        }`}
      >
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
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
              className="hidden rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 md:inline-flex"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleQuickJump} className="relative hidden w-64 sm:block lg:w-80">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Quick jump (e.g. Bookings, Pricing)..."
                className="w-full rounded-xl border border-slate-200/80 bg-slate-50/90 py-1.5 pl-9 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:bg-white"
              />
            </form>
          </div>

          {/* Right Header Controls */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              to="/support"
              className="hidden rounded-xl bg-slate-50 p-2 text-slate-500 transition hover:bg-[#D9E8EF]/60 hover:text-[#0878C9] sm:inline-flex"
              title="Support Tickets"
            >
              <LifeBuoy className="h-4 w-4" />
            </Link>
            <Link
              to="/bookings"
              className="relative rounded-xl bg-slate-50 p-2 text-slate-500 transition hover:bg-[#D9E8EF]/60 hover:text-[#0878C9]"
              title="Live Bookings"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#0878C9]" />
            </Link>

            {user && (
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 py-1 pl-1.5 pr-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#0878C9] to-[#0878C9] text-xs font-bold text-white">
                  {initials}
                </div>
                <div className="hidden text-left sm:block">
                  <div className="text-xs font-semibold leading-tight text-slate-800">
                    {user.name}
                  </div>
                  <div className="text-[10px] font-medium uppercase tracking-wide text-[#0878C9]">
                    {user.role.replace(/_/g, ' ')}
                  </div>
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Page Title & Breadcrumb Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-5 sm:px-6">
          <h1 className="text-xl font-bold tracking-tight text-[#123456]">{currentTitle}</h1>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/" className="hover:text-[#0878C9]">
              <Home className="h-3.5 w-3.5" />
            </Link>
            <span>/</span>
            <span>Admin</span>
            <span>/</span>
            <span className="font-medium text-[#0878C9]">{currentTitle}</span>
          </div>
        </div>

        {/* Main View */}
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
