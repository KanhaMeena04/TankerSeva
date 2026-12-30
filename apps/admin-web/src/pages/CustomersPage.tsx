import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Calendar,
  CheckCircle2,
  Eye,
  Gift,
  IndianRupee,
  MapPin,
  Phone,
  RotateCcw,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { PageHeader, StatCard, StatusPill } from '../components/AdminUi';
import { DataTable } from '../components/DataTable';
import { adminHttpClient } from '../services/api';

interface SavedAddressItem {
  label?: string;
  houseOrFlat?: string;
  street?: string;
  localityName?: string;
  city?: string;
  cityName?: string;
  pincode?: string;
}

interface RecentBookingItem {
  id: string;
  bookingCode: string;
  status: string;
  bookingType: string;
  totalAmountMinor: number;
  createdAt: string;
}

interface ReferredUserItem {
  id: string;
  name: string;
  mobile: string;
  createdAt: string;
}

interface CustomerRow {
  id: string;
  customerCode?: string;
  avatarUrl?: string;
  name: string;
  mobile: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  referralCode?: string;
  referredByCode?: string;
  walletBalanceMinor?: number;
  referralEarningsMinor?: number;
  referralCount?: number;
  referredUsers?: ReferredUserItem[];
  savedAddresses: SavedAddressItem[];
  totalBookings: number;
  activeBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  recentBookings: RecentBookingItem[];
}

interface CustomerReferralSettings {
  enabled: boolean;
  referrerRewardMinor: number;
  welcomeRewardMinor: number;
  customerShareMessage?: string;
  customerPosterUrl?: string;
  supplierShareMessage?: string;
  supplierPosterUrl?: string;
}

const AVATAR_TONES = [
  'bg-[#DCFCE7] text-[#15803D]',
  'bg-[#DBEAFE] text-[#1D4ED8]',
  'bg-[#FEF3C7] text-[#B45309]',
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#FEE2E2] text-[#B91C1C]',
];

export function CustomersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<CustomerRow | null>(null);
  const [walletType, setWalletType] = useState<'CREDIT' | 'DEBIT'>('CREDIT');
  const [walletRupees, setWalletRupees] = useState('');
  const [walletReason, setWalletReason] = useState('');
  const [refEnabled, setRefEnabled] = useState(true);
  const [referrerRupees, setReferrerRupees] = useState('50');
  const [welcomeRupees, setWelcomeRupees] = useState('50');
  const [custShareMsg, setCustShareMsg] = useState('');
  const [custPosterUrl, setCustPosterUrl] = useState('');
  const [supShareMsg, setSupShareMsg] = useState('');
  const [supPosterUrl, setSupPosterUrl] = useState('');

  const { data: customersRaw, isLoading } = useQuery({
    queryKey: ['admin-customers'],
    queryFn: async () => (await adminHttpClient.get<CustomerRow[]>('/admin/customers')).data,
  });
  const customers = Array.isArray(customersRaw) ? customersRaw : [];

  const { data: refSettings } = useQuery({
    queryKey: ['admin-customer-referral-settings'],
    queryFn: async () => {
      const res = await adminHttpClient.get<CustomerReferralSettings>(
        '/admin/customer-referral-settings'
      );
      if (res.data) {
        setRefEnabled(res.data.enabled);
        setReferrerRupees(String(Math.round((res.data.referrerRewardMinor ?? 5000) / 100)));
        setWelcomeRupees(String(Math.round((res.data.welcomeRewardMinor ?? 5000) / 100)));
        setCustShareMsg(res.data.customerShareMessage ?? '');
        setCustPosterUrl(res.data.customerPosterUrl ?? '');
        setSupShareMsg(res.data.supplierShareMessage ?? '');
        setSupPosterUrl(res.data.supplierPosterUrl ?? '');
      }
      return res.data;
    },
  });

  const saveRefMutation = useMutation({
    mutationFn: () =>
      adminHttpClient.patch('/admin/customer-referral-settings', {
        enabled: refEnabled,
        referrerRewardMinor: Math.max(0, Math.round(Number(referrerRupees || 0) * 100)),
        welcomeRewardMinor: Math.max(0, Math.round(Number(welcomeRupees || 0) * 100)),
        customerShareMessage: custShareMsg,
        customerPosterUrl: custPosterUrl,
        supplierShareMessage: supShareMsg,
        supplierPosterUrl: supPosterUrl,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customer-referral-settings'] }),
  });

  const walletMutation = useMutation({
    mutationFn: ({ id, type, amountMinor, description }: { id: string; type: 'CREDIT' | 'DEBIT'; amountMinor: number; description: string }) =>
      adminHttpClient.post<{ walletBalanceMinor: number }>(`/admin/customers/${id}/wallet`, {
        type,
        amountMinor,
        description,
      }),
    onSuccess: (res, vars) => {
      setWalletRupees('');
      setWalletReason('');
      if (selected && selected.id === vars.id && res?.data) {
        setSelected({ ...selected, walletBalanceMinor: res.data.walletBalanceMinor });
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminHttpClient.patch(`/admin/customers/${id}/status`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
  });

  const activeCount = customers.filter((c) => c.isActive).length;
  const totalBookings = customers.reduce((sum, c) => sum + (c.totalBookings ?? 0), 0);
  const totalSpentMinor = customers.reduce(
    (sum, c) =>
      sum +
      (c.recentBookings ?? []).reduce((s, b) => s + (b.totalAmountMinor ?? 0), 0),
    0
  );
  const activePct = customers.length
    ? `${((activeCount / customers.length) * 100).toFixed(1)}%`
    : '0%';

  const filtered = customers.filter((c) => {
    if (statusFilter === 'ACTIVE' && !c.isActive) return false;
    if (statusFilter === 'BLOCKED' && c.isActive) return false;
    return true;
  });

  const columns: ColumnDef<CustomerRow, unknown>[] = [
    {
      accessorKey: 'name',
      header: 'Customer',
      cell: ({ row }) => {
        const initials = (row.original.name || 'C')
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        const tone = AVATAR_TONES[row.index % AVATAR_TONES.length];
        return (
          <div className="flex items-center gap-3">
            {row.original.avatarUrl ? (
              <img
                src={row.original.avatarUrl}
                alt={row.original.name}
                className="h-9 w-9 shrink-0 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${tone}`}
              >
                {initials}
              </div>
            )}
            <div>
              <div className="font-bold text-[#0F172A]">{row.original.name}</div>
              <div className="font-mono text-[10px] font-bold text-[#123456]">
                {row.original.customerCode || `ID: ${row.original.id.slice(-8).toUpperCase()}`}
              </div>
              {row.original.email ? (
                <div className="text-[10px] text-slate-400">{row.original.email}</div>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: 'mobile',
      header: 'Mobile',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <Phone className="h-3.5 w-3.5 text-slate-400" />
          {row.original.mobile}
        </span>
      ),
    },
    {
      header: 'Addresses',
      cell: ({ row }) => {
        const addrs = row.original.savedAddresses ?? [];
        if (addrs.length === 0) {
          return <span className="text-slate-400">No address</span>;
        }
        const first = addrs[0];
        const localityParts = (first.localityName ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const localityCityState =
          localityParts.length >= 2
            ? localityParts.slice(-2).join(', ')
            : localityParts[0] || '';
        const cityDisplay =
          first.cityName ||
          [first.city, (first as { state?: string }).state].filter(Boolean).join(', ') ||
          localityCityState ||
          first.label ||
          'Saved Address';
        return (
          <div className="max-w-[200px] text-xs text-slate-700">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
              <span className="truncate font-semibold">{cityDisplay}</span>
            </div>
            {addrs.length > 1 && (
              <span className="ml-5 text-[10px] font-semibold text-slate-400">
                +{addrs.length - 1} more
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: 'Referral & Wallet',
      cell: ({ row }) => (
        <div className="space-y-0.5 text-xs">
          <div className="font-mono font-bold text-[#0F172A]">
            {row.original.referralCode || '—'}{' '}
            <span className="font-sans text-[10px] font-semibold text-slate-500">
              ({row.original.referralCount ?? 0} ref)
            </span>
          </div>
          <div className="font-bold text-[#059669]">
            Wallet: ₹{Math.round((row.original.walletBalanceMinor ?? 0) / 100).toLocaleString('en-IN')}
          </div>
        </div>
      ),
    },
    {
      header: 'Total Bookings',
      cell: ({ row }) => (
        <div>
          <span className="font-bold text-[#0F172A]">{row.original.totalBookings}</span>
          <span className="ml-1 text-[11px] text-slate-400">
            ({row.original.activeBookings} active)
          </span>
        </div>
      ),
    },
    {
      header: 'Recent Spend',
      cell: ({ row }) => {
        const spend = (row.original.recentBookings ?? []).reduce(
          (s, b) => s + (b.totalAmountMinor ?? 0),
          0
        );
        return (
          <span className="font-semibold text-[#0F172A]">
            ₹{Math.round(spend / 100).toLocaleString('en-IN')}
          </span>
        );
      },
    },
    {
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.isActive ? 'Active' : 'Blocked'}
          tone={row.original.isActive ? 'green' : 'rose'}
        />
      ),
    },
    {
      header: 'Joined On',
      cell: ({ row }) =>
        row.original.createdAt
          ? new Date(row.original.createdAt).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : '—',
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelected(row.original)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          <button
            type="button"
            onClick={() =>
              statusMutation.mutate({ id: row.original.id, isActive: !row.original.isActive })
            }
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold text-white transition ${
              row.original.isActive
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#059669] hover:bg-[#047857]'
            }`}
          >
            {row.original.isActive ? 'Suspend' : 'Activate'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers Management"
        subtitle="Manage all registered customers from Mobile App & Website."
        icon={Users}
        breadcrumb="Customers"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Customers"
          value={customers.length.toLocaleString('en-IN')}
          tone="green"
          icon={Users}
        />
        <StatCard
          label="Active Customers"
          value={activeCount.toLocaleString('en-IN')}
          badge={activePct}
          tone="blue"
          icon={CheckCircle2}
        />
        <StatCard
          label="Total Bookings"
          value={totalBookings.toLocaleString('en-IN')}
          tone="amber"
          icon={Calendar}
        />
        <StatCard
          label="Recent Spend"
          value={`₹${Math.round(totalSpentMinor / 100).toLocaleString('en-IN')}`}
          tone="purple"
          icon={IndianRupee}
        />
      </div>

      {/* Dynamic Customer Refer & Earn Settings */}
      <div className="rounded-2xl border border-[#DCE6E2] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAFBF1] text-[#059669]">
              <Gift className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Customer Refer &amp; Earn Settings (Dynamic)
              </h3>
              <p className="text-[11px] text-slate-500">
                Non-withdrawable booking wallet credits for referrer &amp; new customer
                {refSettings ? ` · Active: ${refSettings.enabled ? 'ON' : 'OFF'}` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6E2] px-3 py-1.5 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={refEnabled}
                onChange={(e) => setRefEnabled(e.target.checked)}
              />
              Enabled
            </label>
            <div className="flex items-center gap-1 rounded-xl border border-[#DCE6E2] px-2.5 py-1 text-xs">
              <span className="font-semibold text-slate-500">Referrer ₹</span>
              <input
                type="number"
                value={referrerRupees}
                onChange={(e) => setReferrerRupees(e.target.value)}
                className="w-16 font-bold text-[#0F172A] outline-none"
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-[#DCE6E2] px-2.5 py-1 text-xs">
              <span className="font-semibold text-slate-500">New User ₹</span>
              <input
                type="number"
                value={welcomeRupees}
                onChange={(e) => setWelcomeRupees(e.target.value)}
                className="w-16 font-bold text-[#0F172A] outline-none"
              />
            </div>
            <button
              type="button"
              disabled={saveRefMutation.isPending}
              onClick={() => saveRefMutation.mutate()}
              className="rounded-xl bg-[#064E3B] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#053E2F] disabled:opacity-50"
            >
              {saveRefMutation.isPending ? 'Saving...' : 'Save Rules'}
            </button>
          </div>
        </div>
        <div className="mt-3 grid gap-3 border-t border-[#E2EAE6] pt-3 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-600">
              Customer Share Message (use {'{code}'}, {'{reward}'}, {'{url}'})
            </label>
            <textarea
              rows={2}
              value={custShareMsg}
              onChange={(e) => setCustShareMsg(e.target.value)}
              placeholder="Custom WhatsApp/Share message for Customer App..."
              className="mt-1 w-full rounded-xl border border-[#DCE6E2] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={custPosterUrl}
              onChange={(e) => setCustPosterUrl(e.target.value)}
              placeholder="Customer Referral Poster Image URL (https://...)"
              className="mt-1.5 w-full rounded-xl border border-[#DCE6E2] bg-white px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600">
              Supplier Share Message (use {'{code}'}, {'{reward}'}, {'{url}'})
            </label>
            <textarea
              rows={2}
              value={supShareMsg}
              onChange={(e) => setSupShareMsg(e.target.value)}
              placeholder="Custom WhatsApp/Share message for Supplier App..."
              className="mt-1 w-full rounded-xl border border-[#DCE6E2] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              value={supPosterUrl}
              onChange={(e) => setSupPosterUrl(e.target.value)}
              placeholder="Supplier Referral Poster Image URL (https://...)"
              className="mt-1.5 w-full rounded-xl border border-[#DCE6E2] bg-white px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-[#E2EAE6] bg-white p-12 text-center text-sm text-slate-400">
          Loading customers...
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          searchPlaceholder="Search by name, mobile or customer ID..."
          recordLabel="customers"
          toolbar={
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <option value="">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="BLOCKED">Blocked</option>
              </select>
              {statusFilter && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('')}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
            </div>
          }
        />
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/50 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE6E2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#EEF3F0] pb-3.5">
              <div className="flex items-center gap-3">
                {selected.avatarUrl ? (
                  <img
                    src={selected.avatarUrl}
                    alt={selected.name}
                    className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EAF4FF] text-sm font-extrabold text-[#123456]">
                    {(selected.name || 'C').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-[#0F172A]">{selected.name}</h2>
                    {selected.customerCode && (
                      <span className="rounded-md bg-[#EAF4FF] px-2 py-0.5 font-mono text-xs font-extrabold text-[#123456]">
                        {selected.customerCode}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {selected.mobile} {selected.email ? `· ${selected.email}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#CFE2FC] bg-[#EDF5FF] p-3 text-center">
                <p className="text-xl font-extrabold text-[#1D4ED8]">{selected.totalBookings}</p>
                <p className="text-[11px] font-medium text-slate-600">Total</p>
              </div>
              <div className="rounded-xl border border-[#FBE6B4] bg-[#FFF9E8] p-3 text-center">
                <p className="text-xl font-extrabold text-[#B45309]">{selected.activeBookings}</p>
                <p className="text-[11px] font-medium text-slate-600">Active</p>
              </div>
              <div className="rounded-xl border border-[#CBEED8] bg-[#EAFBF1] p-3 text-center">
                <p className="text-xl font-extrabold text-[#047857]">{selected.completedBookings}</p>
                <p className="text-[11px] font-medium text-slate-600">Completed</p>
              </div>
              <div className="rounded-xl border border-[#FBCFD4] bg-[#FFF0F1] p-3 text-center">
                <p className="text-xl font-extrabold text-[#B91C1C]">{selected.cancelledBookings}</p>
                <p className="text-[11px] font-medium text-slate-600">Cancelled</p>
              </div>
            </div>

            {/* Referral & Non-Withdrawable Wallet Controls */}
            <div className="mt-5 rounded-xl border border-[#DCE6E2] bg-[#F8FAFC] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-[#059669]" />
                  <span className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                    Booking Wallet &amp; Referrals
                  </span>
                </div>
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-extrabold text-[#065F46]">
                  Balance: ₹{Math.round((selected.walletBalanceMinor ?? 0) / 100).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600">
                <span>
                  Referral Code:{' '}
                  <strong className="font-mono text-[#0F172A]">{selected.referralCode || '—'}</strong>
                </span>
                <span>
                  Referred By:{' '}
                  <strong className="font-mono text-[#0F172A]">{selected.referredByCode || 'Direct'}</strong>
                </span>
                <span>
                  Total Referrals: <strong className="text-[#0F172A]">{selected.referralCount ?? 0}</strong>
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={walletType}
                  onChange={(e) => setWalletType(e.target.value as 'CREDIT' | 'DEBIT')}
                  className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs font-bold"
                >
                  <option value="CREDIT">+ Credit ₹</option>
                  <option value="DEBIT">- Debit ₹</option>
                </select>
                <input
                  type="number"
                  placeholder="Amount ₹"
                  value={walletRupees}
                  onChange={(e) => setWalletRupees(e.target.value)}
                  className="w-24 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Reason / note"
                  value={walletReason}
                  onChange={(e) => setWalletReason(e.target.value)}
                  className="min-w-[160px] flex-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={walletMutation.isPending || Number(walletRupees) <= 0}
                  onClick={() =>
                    walletMutation.mutate({
                      id: selected.id,
                      type: walletType,
                      amountMinor: Math.round(Number(walletRupees) * 100),
                      description: walletReason.trim() || `Admin ${walletType.toLowerCase()}`,
                    })
                  }
                  className="rounded-lg bg-[#064E3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#053E2F] disabled:opacity-50"
                >
                  Apply
                </button>
              </div>

              {(selected.referredUsers ?? []).length > 0 && (
                <div className="mt-3 border-t border-[#E2E8F0] pt-2.5">
                  <p className="text-[11px] font-extrabold uppercase text-slate-500">
                    Users Referred ({selected.referredUsers?.length})
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selected.referredUsers?.map((ru) => (
                      <span
                        key={ru.id}
                        className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        {ru.name} ({ru.mobile})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Saved Addresses
              </h3>
              {selected.savedAddresses.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-400">No saved addresses.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {selected.savedAddresses.map((addr, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[#F4F8F6] px-3.5 py-2.5 text-xs text-slate-700"
                    >
                      <span className="font-bold text-[#0F172A]">{addr.label || 'Address'}:</span>{' '}
                      {[addr.houseOrFlat, addr.street, addr.pincode].filter(Boolean).join(', ')}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                Recent Bookings
              </h3>
              {selected.recentBookings.length === 0 ? (
                <p className="mt-1.5 text-xs text-slate-400">No bookings yet.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {selected.recentBookings.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EEF3F0] px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-mono font-bold text-[#0F172A]">{b.bookingCode}</span>
                      <span className="text-slate-500">{b.bookingType}</span>
                      <span className="font-bold text-[#059669]">
                        ₹{Math.round(b.totalAmountMinor / 100).toLocaleString('en-IN')}
                      </span>
                      <StatusPill label={b.status} tone="green" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
