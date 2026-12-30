import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Droplet,
  Eye,
  FileWarning,
  MoreVertical,
  Pause,
  Phone,
  Plus,
  ShieldCheck,
  Truck,
  User,
  UserCheck,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type { SupplierProfileDTO } from '@tankerseva/shared-types';
import { HeroBanner, PageHeader, StatCard, StatusPill, type PillTone } from '../components/AdminUi';
import { DataTable } from '../components/DataTable';
import { SupplierDetailDrawer } from '../components/SupplierDetailDrawer';
import { adminApi, adminHttpClient } from '../services/api';

type ExtendedSupplierRow = SupplierProfileDTO & {
  supplierType?: string;
  cityName?: string;
  tankersCount?: number;
  driversCount?: number;
  dailyAssignedCount?: number;
  completedDeliveriesCount?: number;
};

type StatusTab = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'ALL';

function verificationTone(status: string): PillTone {
  const s = (status || '').toUpperCase();
  if (s === 'APPROVED') return 'green';
  if (s.includes('PENDING') || s === 'UNDER_REVIEW') return 'amber';
  if (s === 'REJECTED' || s === 'SUSPENDED') return 'rose';
  return 'slate';
}

function isPendingStatus(status: string) {
  const s = (status || '').toUpperCase();
  return s.includes('PENDING') || s === 'UNDER_REVIEW';
}

export function SuppliersPage() {
  const queryClient = useQueryClient();
  const [statusTab, setStatusTab] = useState<StatusTab>('PENDING');
  const [filterType, setFilterType] = useState<
    'ALL' | 'INDIVIDUAL_OWNER' | 'MULTIPLE_TANKER_OWNER'
  >('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{
    message: string;
    targetTab: StatusTab;
    tone: 'green' | 'rose' | 'amber';
  } | null>(null);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<{
    row: ExtendedSupplierRow;
    top: number;
    left: number;
  } | null>(null);

  // Manual create form state
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('+91');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [cityId, setCityId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [supplierType, setSupplierType] = useState<'INDIVIDUAL' | 'FLEET'>('INDIVIDUAL');
  const [loginPin, setLoginPin] = useState('');

  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [openMenu]);

  const { data: supRes } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: () => adminApi.admin.listSuppliers({ page: 1, limit: 200 }),
  });

  const { data: citiesRes } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });
  const cities = citiesRes?.data ?? [];

  const { data: zonesRes } = useQuery({
    queryKey: ['city-zones-admin', cityId || cities[0]?.id],
    queryFn: () => adminApi.cities.listZones(cityId || cities[0].id),
    enabled: Boolean(cityId || cities[0]?.id),
  });
  const zones = zonesRes?.data ?? [];

  const verifyMutation = useMutation({
    mutationFn: ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: 'APPROVED' | 'REJECTED' | 'SUSPENDED';
      notes?: string;
      businessName?: string;
    }) => adminApi.admin.verifySupplier(id, { verificationStatus: status, notes }),
    onSuccess: (_res, vars) => {
      setOpenMenu(null);
      const label = vars.businessName || 'Supplier';
      const targetTab: StatusTab =
        vars.status === 'APPROVED'
          ? 'APPROVED'
          : vars.status === 'REJECTED'
            ? 'REJECTED'
            : 'SUSPENDED';
      const tone =
        vars.status === 'APPROVED' ? 'green' : vars.status === 'REJECTED' ? 'rose' : 'amber';
      setActionToast({
        message: `${label} ${vars.status.toLowerCase()} — moved to ${targetTab} tab.`,
        targetTab,
        tone,
      });
      if (selectedSupplierId === vars.id) {
        setSelectedSupplierId(null);
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-supplier-detail', vars.id] });
    },
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: ({ id, availability }: { id: string; availability: 'ONLINE' | 'OFFLINE' }) =>
      adminHttpClient.patch(`/admin/suppliers/${id}/availability`, { availability }),
    onSuccess: (_res, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-supplier-detail', vars.id] });
      setActionToast({
        message: `Supplier marked ${vars.availability}.`,
        targetTab: statusTab,
        tone: vars.availability === 'ONLINE' ? 'green' : 'amber',
      });
    },
    onError: (err) => {
      setActionToast({
        message: err instanceof Error ? err.message : 'Could not toggle availability',
        targetTab: statusTab,
        tone: 'rose',
      });
    },
  });

  const manualCreateMutation = useMutation({
    mutationFn: async () => {
      const targetCity = cities.find((c) => c.id === cityId) ?? cities[0];
      if (!targetCity) {
        throw new Error('Please add at least one City in Cities & Zones first.');
      }
      const targetZone = zones.find((z) => z.id === zoneId) ?? zones[0];
      const cleanDigits = mobile.replace(/\D/g, '');
      const resolvedPin =
        loginPin.trim().length === 4
          ? loginPin.trim()
          : cleanDigits.length >= 4
            ? cleanDigits.slice(-4)
            : '1234';
      const res = await adminApi.admin.createSupplierManual({
        ownerName: ownerName.trim(),
        mobile: mobile.trim(),
        businessName: businessName.trim(),
        businessAddress: businessAddress.trim(),
        supplierType,
        cityId: targetCity.id,
        zoneIds: targetZone ? [targetZone.id] : [],
        serviceLocation: targetCity.center,
        panNumber: panNumber.trim().toUpperCase(),
        loginPin: resolvedPin,
        bankDetails: {
          accountHolderName: ownerName.trim(),
          bankName: bankName.trim() || 'Bank Account',
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        },
        autoApprove: true,
      } as Parameters<typeof adminApi.admin.createSupplierManual>[0] & {
        loginPin?: string;
        supplierType?: string;
      });
      return res.data as unknown as { temporaryPin: string; mobile: string };
    },
    onSuccess: (data) => {
      setCreatedCreds(
        `Pre-Approved Supplier created! Login Mobile: ${data.mobile || mobile} · 4-Digit Login PIN: ${data.temporaryPin}`
      );
      setOwnerName('');
      setMobile('+91');
      setBusinessName('');
      setBusinessAddress('');
      setPanNumber('');
      setBankName('');
      setAccountNumber('');
      setIfscCode('');
      setLoginPin('');
      setShowCreate(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
    },
    onError: (err) => {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data
          ?.message ||
        (err as { message?: string })?.message ||
        'Failed to create supplier';
      setActionToast({ message: `Error: ${msg}`, targetTab: 'ALL', tone: 'rose' });
    },
  });

  const allSuppliers = (supRes?.data.items ?? []) as ExtendedSupplierRow[];
  const pendingCount = allSuppliers.filter((s) => isPendingStatus(s.verificationStatus)).length;
  const approvedCount = allSuppliers.filter((s) => s.verificationStatus === 'APPROVED').length;
  const rejectedCount = allSuppliers.filter((s) => s.verificationStatus === 'REJECTED').length;
  const suspendedCount = allSuppliers.filter((s) => s.verificationStatus === 'SUSPENDED').length;

  const isMultipleOwner = (s: ExtendedSupplierRow) =>
    s.supplierType === 'MULTIPLE_TANKER_OWNER' || (s.tankersCount ?? 0) > 1;

  const typeFiltered = allSuppliers.filter((s) => {
    if (filterType === 'INDIVIDUAL_OWNER') return !isMultipleOwner(s);
    if (filterType === 'MULTIPLE_TANKER_OWNER') return isMultipleOwner(s);
    return true;
  });

  const filteredSuppliers = typeFiltered.filter((s) => {
    if (statusTab === 'PENDING') return isPendingStatus(s.verificationStatus);
    if (statusTab === 'APPROVED') return s.verificationStatus === 'APPROVED';
    if (statusTab === 'REJECTED') return s.verificationStatus === 'REJECTED';
    if (statusTab === 'SUSPENDED') return s.verificationStatus === 'SUSPENDED';
    return true;
  });

  const indCount = allSuppliers.filter((s) => !isMultipleOwner(s)).length;
  const fleetCount = allSuppliers.filter((s) => isMultipleOwner(s)).length;
  const pct = (n: number) =>
    allSuppliers.length ? `${((n / allSuppliers.length) * 100).toFixed(1)}%` : '0%';

  const columns: ColumnDef<ExtendedSupplierRow, unknown>[] = [
    {
      accessorKey: 'businessName',
      header: 'Business Name',
      cell: ({ row }) => {
        const s = row.original;
        const fleet = isMultipleOwner(s);
        return (
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#0F172A]">{s.businessName}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                  fleet
                    ? 'bg-[#EDE9FE] text-[#6D28D9]'
                    : 'bg-[#DBEAFE] text-[#1D4ED8]'
                }`}
              >
                {fleet ? 'Fleet' : 'Individual'}
              </span>
            </div>
            {s.cityName && (
              <div className="text-[11px] text-slate-400">{s.cityName}</div>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'ownerName',
      header: 'Owner',
      cell: ({ row }) =>
        row.original.ownerName ? (
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <User className="h-3.5 w-3.5 text-slate-400" />
            {row.original.ownerName}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      accessorKey: 'mobile',
      header: 'Mobile',
      cell: ({ row }) =>
        row.original.mobile ? (
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <Phone className="h-3.5 w-3.5 text-slate-400" />
            {row.original.mobile}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      header: 'Fleet / Daily Supply',
      cell: ({ row }) => {
        const s = row.original;
        const tc = s.tankersCount ?? 0;
        const dc = s.driversCount ?? 0;
        const daily = s.dailyAssignedCount ?? 0;
        return (
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="rounded-lg bg-[#F4F8F6] px-2 py-0.5 font-semibold text-slate-700">
              {tc} {tc === 1 ? 'Tanker' : 'Tankers'} · {dc} {dc === 1 ? 'Driver' : 'Drivers'}
            </span>
            {daily > 0 && (
              <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 font-bold text-[#15803D]">
                {daily} Daily
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'verificationStatus',
      header: 'Verification',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.verificationStatus.replace(/_/g, ' ')}
          tone={verificationTone(row.original.verificationStatus)}
        />
      ),
    },
    {
      accessorKey: 'availability',
      header: 'Availability',
      cell: ({ row }) => {
        const online = row.original.availability === 'ONLINE';
        const isApproved = row.original.verificationStatus === 'APPROVED';
        return (
          <button
            type="button"
            disabled={!isApproved || toggleAvailabilityMutation.isPending}
            title={isApproved ? 'Click to toggle Online / Offline' : 'Approve supplier first'}
            onClick={() =>
              toggleAvailabilityMutation.mutate({
                id: row.original.id,
                availability: online ? 'OFFLINE' : 'ONLINE',
              })
            }
            className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
              online
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                online ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                  online ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            {online ? 'Online' : 'Offline'}
          </button>
        );
      },
    },
    {
      header: 'Reliability',
      cell: ({ row }) => (
        <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
          {row.original.reliabilityScore}%
        </span>
      ),
    },
    {
      header: 'Actions',
      cell: ({ row }) => {
        const s = row.original;
        const isOpen = openMenu?.row.id === s.id;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSupplierId(s.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#064E3B] transition hover:bg-[#EAFBF1]"
            >
              <Eye className="h-3.5 w-3.5" /> View
            </button>

            <button
              type="button"
              aria-label="More actions"
              onClick={(e) => {
                e.stopPropagation();
                if (isOpen) {
                  setOpenMenu(null);
                  return;
                }
                const rect = e.currentTarget.getBoundingClientRect();
                const menuHeight = 140;
                const openUp = window.innerHeight - rect.bottom < menuHeight;
                setOpenMenu({
                  row: s,
                  top: openUp ? rect.top - menuHeight + 8 : rect.bottom + 6,
                  left: Math.max(12, rect.right - 168),
                });
              }}
              className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                isOpen
                  ? 'border-[#064E3B] bg-[#064E3B] text-white'
                  : 'border-[#DCE6E2] bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    manualCreateMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Suppliers & KYC"
        subtitle="Onboard, verify and manage water tanker suppliers, owners and their KYC documents."
        icon={UserCheck}
        breadcrumb="Suppliers & KYC"
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#053E2F]"
          >
            <Plus className="h-4 w-4" />
            {showCreate ? 'Close Form' : 'Manual Onboard Supplier'}
          </button>
        }
      />

      <HeroBanner
        title="Supplier Onboarding & Verification"
        subtitle="Review KYC applications in the Pending queue. Once approved, rejected, or suspended, the supplier moves automatically to its respective tab."
        icon={ShieldCheck}
        variant="shield"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Suppliers"
          value={allSuppliers.length}
          tone="green"
          icon={Users}
        />
        <StatCard
          label="Pending Verification"
          value={pendingCount}
          tone="blue"
          icon={Clock}
        />
        <StatCard
          label="Approved"
          value={approvedCount}
          badge={pct(approvedCount)}
          tone="amber"
          icon={CheckCircle2}
        />
        <StatCard
          label="Rejected / Suspended"
          value={rejectedCount + suspendedCount}
          badge={pct(rejectedCount + suspendedCount)}
          tone="rose"
          icon={XCircle}
        />
      </div>

      {actionToast && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
            actionToast.tone === 'green'
              ? 'border-[#CBEAD9] bg-[#EAFBF1] text-[#065F46]'
              : actionToast.tone === 'rose'
                ? 'border-rose-200 bg-rose-50 text-rose-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <span>✓ {actionToast.message}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusTab(actionToast.targetTab);
                setActionToast(null);
              }}
              className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold shadow-sm hover:bg-slate-50"
            >
              View {actionToast.targetTab} Tab
            </button>
            <button
              type="button"
              onClick={() => setActionToast(null)}
              className="p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {createdCreds && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-3 text-xs font-semibold text-[#065F46]">
          {createdCreds}
        </div>
      )}

      {/* Owner Type Selector Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', `All Suppliers (${allSuppliers.length})`, Users],
              ['INDIVIDUAL_OWNER', `Individual Owners (${indCount})`, User],
              [
                'MULTIPLE_TANKER_OWNER',
                `Multiple Tanker / Fleet Owners (${fleetCount})`,
                Truck,
              ],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterType(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                filterType === key
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Verification Status Queue Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#DCE6E2] pb-2.5">
        {(
          [
            ['PENDING', 'Pending KYC', pendingCount, 'amber'],
            ['APPROVED', 'Approved', approvedCount, 'green'],
            ['REJECTED', 'Rejected', rejectedCount, 'rose'],
            ['SUSPENDED', 'Suspended', suspendedCount, 'slate'],
            ['ALL', 'All Statuses', allSuppliers.length, 'blue'],
          ] as const
        ).map(([key, label, count, tone]) => {
          const active = statusTab === key;
          const badgeTone = active
            ? 'bg-white/20 text-white'
            : tone === 'amber'
              ? 'bg-[#FEF3C7] text-[#B45309]'
              : tone === 'green'
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : tone === 'rose'
                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                  : tone === 'blue'
                    ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                    : 'bg-slate-100 text-slate-600';
          return (
            <button
              key={key}
              type="button"
              onClick={() => setStatusTab(key)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-[#E8F6EE] hover:text-[#064E3B]'
              }`}
            >
              {label}
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeTone}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card sm:grid-cols-3"
        >
          <input
            required
            placeholder="Owner Name"
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="Mobile (+91...)"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="Business Name"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="Business Address"
            value={businessAddress}
            onChange={(e) => setBusinessAddress(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <select
            value={cityId || cities[0]?.id || ''}
            onChange={(e) => setCityId(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={zoneId || zones[0]?.id || ''}
            onChange={(e) => setZoneId(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
          <select
            value={supplierType}
            onChange={(e) => setSupplierType(e.target.value as 'INDIVIDUAL' | 'FLEET')}
            className="rounded-xl px-3 py-2 text-xs"
          >
            <option value="INDIVIDUAL">Individual Tanker Owner</option>
            <option value="FLEET">Fleet Owner (Multiple Tankers)</option>
          </select>
          <input
            required
            placeholder="PAN Number *"
            value={panNumber}
            onChange={(e) => setPanNumber(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            placeholder="Bank Name"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="Bank Account No. *"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            required
            placeholder="IFSC Code *"
            value={ifscCode}
            onChange={(e) => setIfscCode(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            placeholder="4-Digit Login PIN (blank = last 4 digits of mobile)"
            value={loginPin}
            maxLength={4}
            onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-3">
            <span className="text-xs font-medium text-[#059669]">
              Admin-added partners are Pre-Approved for immediate PIN login.
            </span>
            <button
              type="submit"
              disabled={manualCreateMutation.isPending}
              className="rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
            >
              Create &amp; Pre-Approve Supplier
            </button>
          </div>
        </form>
      )}

      <DataTable
        columns={columns}
        data={filteredSuppliers}
        searchPlaceholder="Search by business name, owner, mobile or city..."
        recordLabel="Suppliers"
        emptyText={
          statusTab === 'PENDING'
            ? 'All caught up! No pending supplier KYC requests right now.'
            : `No ${statusTab.toLowerCase()} suppliers found.`
        }
      />

      {/* Floating Actions Dropdown Menu (never clipped by table overflow) */}
      {openMenu && (
        <div
          style={{ top: openMenu.top, left: openMenu.left }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 overflow-hidden rounded-xl border border-[#DCE6E2] bg-white p-1.5 shadow-xl shadow-slate-900/10"
        >
          {openMenu.row.verificationStatus !== 'APPROVED' && (
            <button
              type="button"
              disabled={verifyMutation.isPending}
              onClick={() =>
                verifyMutation.mutate({
                  id: openMenu.row.id,
                  status: 'APPROVED',
                  businessName: openMenu.row.businessName,
                })
              }
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#047857] transition hover:bg-[#EAFBF1]"
            >
              <Check className="h-3.5 w-3.5" /> Approve Supplier
            </button>
          )}
          {openMenu.row.verificationStatus !== 'REJECTED' && (
            <button
              type="button"
              disabled={verifyMutation.isPending}
              onClick={() =>
                verifyMutation.mutate({
                  id: openMenu.row.id,
                  status: 'REJECTED',
                  businessName: openMenu.row.businessName,
                })
              }
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#DC2626] transition hover:bg-rose-50"
            >
              <X className="h-3.5 w-3.5" /> Reject Supplier
            </button>
          )}
          {openMenu.row.verificationStatus !== 'SUSPENDED' && (
            <button
              type="button"
              disabled={verifyMutation.isPending}
              onClick={() =>
                verifyMutation.mutate({
                  id: openMenu.row.id,
                  status: 'SUSPENDED',
                  businessName: openMenu.row.businessName,
                })
              }
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-[#B45309] transition hover:bg-amber-50"
            >
              <Pause className="h-3.5 w-3.5" /> Suspend Supplier
            </button>
          )}
        </div>
      )}

      {/* A-to-Z Supplier Detail Drawer */}
      <SupplierDetailDrawer
        supplierId={selectedSupplierId}
        onClose={() => setSelectedSupplierId(null)}
        actionPending={verifyMutation.isPending}
        onAction={(id, status, notes) => {
          const target = allSuppliers.find((s) => s.id === id);
          verifyMutation.mutate({
            id,
            status,
            notes,
            businessName: target?.businessName,
          });
        }}
      />
    </div>
  );
}

interface FleetRow {
  _id: string;
  vehicleNumber: string;
  capacityLiters: number;
  waterEligibility: string[];
  status: string;
  documentsVerified: boolean;
  vehicleCategory?: string;
  updatedAt?: string;
  supplierId?: { businessName?: string };
}

function fleetStatusTone(status: string): PillTone {
  const s = status.toUpperCase();
  if (s === 'AVAILABLE' || s === 'ACTIVE') return 'green';
  if (s === 'ASSIGNED' || s === 'ON_TRIP' || s === 'IN_TRANSIT') return 'blue';
  if (s === 'MAINTENANCE' || s === 'UNDER_MAINTENANCE') return 'purple';
  return 'slate';
}

export function FleetPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [docsFilter, setDocsFilter] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-fleet'],
    queryFn: () => adminHttpClient.get<FleetRow[]>('/admin/fleet'),
  });

  const fleet = data?.data ?? [];
  const total = fleet.length;
  const available = fleet.filter((f) => f.status?.toUpperCase() === 'AVAILABLE').length;
  const assigned = fleet.filter((f) =>
    ['ASSIGNED', 'ON_TRIP', 'IN_TRANSIT'].includes(f.status?.toUpperCase())
  ).length;
  const maintenance = fleet.filter((f) =>
    ['MAINTENANCE', 'UNDER_MAINTENANCE'].includes(f.status?.toUpperCase())
  ).length;
  const docsPending = fleet.filter((f) => !f.documentsVerified).length;
  const pct = (n: number) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%');

  const filtered = fleet.filter((f) => {
    if (statusFilter && f.status?.toUpperCase() !== statusFilter) return false;
    if (docsFilter === 'VERIFIED' && !f.documentsVerified) return false;
    if (docsFilter === 'PENDING' && f.documentsVerified) return false;
    return true;
  });

  const columns: ColumnDef<FleetRow, unknown>[] = [
    {
      accessorKey: 'vehicleNumber',
      header: 'Vehicle Number',
      cell: ({ row }) => (
        <span className="font-mono text-xs font-extrabold text-[#0F172A]">
          {row.original.vehicleNumber}
        </span>
      ),
    },
    {
      header: 'Supplier',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <Building2 className="h-3.5 w-3.5 text-slate-400" />
          {row.original.supplierId?.businessName ?? 'N/A'}
        </span>
      ),
    },
    {
      header: 'Capacity',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
          <Droplet className="h-3.5 w-3.5 text-slate-400" />
          {row.original.capacityLiters.toLocaleString('en-IN')} L
        </span>
      ),
    },
    {
      header: 'Tanker Spec',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <Truck className="h-3.5 w-3.5 text-slate-400" />
          {row.original.vehicleCategory || 'Water Tanker'}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.status.replace(/_/g, ' ')}
          tone={fleetStatusTone(row.original.status)}
        />
      ),
    },
    {
      header: 'Docs Verified',
      cell: ({ row }) =>
        row.original.documentsVerified ? (
          <StatusPill label="Verified" tone="green" dot={false} />
        ) : (
          <StatusPill label="Pending" tone="amber" dot={false} />
        ),
    },
    {
      header: 'Last Updated',
      cell: ({ row }) =>
        row.original.updatedAt ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {new Date(row.original.updatedAt).toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fleet Tankers"
        subtitle="Manage all tanker vehicles, capacity, assignments and document verification."
        icon={Truck}
        breadcrumb="Fleet Tankers"
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total Tankers" value={total} tone="green" icon={Truck} compact />
        <StatCard
          label="Available"
          value={available}
          badge={pct(available)}
          tone="blue"
          icon={CheckCircle2}
          compact
        />
        <StatCard
          label="Assigned"
          value={assigned}
          badge={pct(assigned)}
          tone="amber"
          icon={Calendar}
          compact
        />
        <StatCard
          label="Under Maintenance"
          value={maintenance}
          badge={pct(maintenance)}
          tone="purple"
          icon={Wrench}
          compact
        />
        <StatCard
          label="Docs Pending"
          value={docsPending}
          badge={pct(docsPending)}
          tone="rose"
          icon={FileWarning}
          compact
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search by vehicle number, supplier or tanker ID..."
        recordLabel="tankers"
        toolbar={
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="">All Status</option>
              <option value="AVAILABLE">Available</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="MAINTENANCE">Maintenance</option>
            </select>
            <select
              value={docsFilter}
              onChange={(e) => setDocsFilter(e.target.value)}
              className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="">Docs Status</option>
              <option value="VERIFIED">Verified</option>
              <option value="PENDING">Pending</option>
            </select>
          </div>
        }
      />
    </div>
  );
}
