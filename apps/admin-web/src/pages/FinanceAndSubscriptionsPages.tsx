import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Banknote,
  Calendar,
  CheckCircle2,
  Crown,
  IndianRupee,
  Landmark,
  Layers,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  formatCurrencyMinor,
  type SettlementDTO,
  type SubscriptionPlanDTO,
} from '@tankerseva/shared-types';
import { PageHeader, StatCard, StatusPill, type PillTone } from '../components/AdminUi';
import { DataTable } from '../components/DataTable';
import { adminApi } from '../services/api';

function settlementTone(status: string): PillTone {
  const s = status.toUpperCase();
  if (s === 'SETTLED' || s === 'PAID' || s === 'COMPLETED' || s === 'RECONCILED') return 'green';
  if (s === 'PENDING') return 'amber';
  if (s === 'FAILED' || s === 'DISPUTED') return 'rose';
  return 'slate';
}

export function FinancePage() {
  const queryClient = useQueryClient();
  const [payoutMsg, setPayoutMsg] = useState<string | null>(null);

  const { data: settlementsRes } = useQuery({
    queryKey: ['admin-settlements'],
    queryFn: () => adminApi.admin.listSettlements(),
  });

  const { data: cashRes } = useQuery({
    queryKey: ['admin-cash-collections'],
    queryFn: () => adminApi.admin.listCashCollections(),
  });

  const reconcileMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'RECONCILED' | 'DISPUTED' }) =>
      adminApi.admin.reconcileCashCollection(id, status),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-cash-collections'] }),
  });

  const runDailyMutation = useMutation({
    mutationFn: () => adminApi.admin.runDailySettlement(),
    onSuccess: (res) => {
      setPayoutMsg(`Daily settlement completed: ${res.data.batchesCreated} batch(es) generated.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-settlements'] });
    },
  });

  const payoutMutation = useMutation({
    mutationFn: (id: string) =>
      adminApi.admin.processSettlementPayout(id, `UTR-${Date.now().toString(36).toUpperCase()}`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-settlements'] }),
  });

  const settlements = settlementsRes?.data ?? [];
  const cashRows = (cashRes?.data ?? []) as {
    id: string;
    method: string;
    amountMinor: number;
    reconciliationStatus: string;
    createdAt?: string;
    remarks?: string;
    bookingId?: { bookingCode?: string };
    supplierId?: { businessName?: string };
  }[];

  const totalNetMinor = settlements.reduce((s, r) => s + (r.netPayableMinor ?? 0), 0);
  const pendingMinor = settlements
    .filter((r) => r.status === 'PENDING')
    .reduce((s, r) => s + (r.netPayableMinor ?? 0), 0);
  const settledMinor = settlements
    .filter((r) => r.status !== 'PENDING' && r.status !== 'FAILED')
    .reduce((s, r) => s + (r.netPayableMinor ?? 0), 0);
  const totalCashMinor = cashRows.reduce((s, r) => s + (r.amountMinor ?? 0), 0);

  const columns: ColumnDef<SettlementDTO, unknown>[] = [
    {
      accessorKey: 'batchCode',
      header: 'Batch Code',
      cell: ({ row }) => (
        <span className="font-mono text-xs font-bold text-[#059669]">{row.original.batchCode}</span>
      ),
    },
    {
      header: 'Gross (₹)',
      cell: ({ row }) => (
        <span className="font-semibold text-[#0F172A]">
          {formatCurrencyMinor(row.original.grossBookingMinor)}
        </span>
      ),
    },
    {
      header: 'Commission (₹)',
      cell: ({ row }) => formatCurrencyMinor(row.original.commissionMinor),
    },
    {
      header: 'Direct Collection Offset (₹)',
      cell: ({ row }) => formatCurrencyMinor(row.original.directCollectionOffsetMinor),
    },
    {
      header: 'Net Payable (₹)',
      cell: ({ row }) => (
        <span className="font-extrabold text-[#059669]">
          {formatCurrencyMinor(row.original.netPayableMinor)}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill label={row.original.status} tone={settlementTone(row.original.status)} />
      ),
    },
    {
      header: 'Actions',
      cell: ({ row }) =>
        row.original.status === 'PENDING' ? (
          <button
            type="button"
            onClick={() =>
              payoutMutation.mutate(
                row.original.id || (row.original as unknown as { _id: string })._id
              )
            }
            className="rounded-lg bg-[#059669] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#047857]"
          >
            Approve Payout
          </button>
        ) : (
          <span className="text-xs font-medium text-slate-500">
            {row.original.payoutReference ?? 'Settled'}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Wallets & Settlements"
        subtitle="Manage supplier wallets, commissions, collections and daily settlements."
        icon={Wallet}
        breadcrumb="Wallets & Settlements"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Wallet Balance"
          value={formatCurrencyMinor(totalNetMinor)}
          tone="green"
          icon={Wallet}
        />
        <StatCard
          label="Direct Collections"
          value={formatCurrencyMinor(totalCashMinor)}
          tone="blue"
          icon={Calendar}
        />
        <StatCard
          label="Pending Settlement"
          value={formatCurrencyMinor(pendingMinor)}
          tone="amber"
          icon={Landmark}
        />
        <StatCard
          label="Settled Total"
          value={formatCurrencyMinor(settledMinor)}
          tone="purple"
          icon={CheckCircle2}
        />
      </div>

      {payoutMsg && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-3 text-xs font-semibold text-[#065F46]">
          {payoutMsg}
        </div>
      )}

      {/* Settlement Batches Section */}
      <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                Wallet &amp; Daily Settlement Reconciliation
              </h2>
              <p className="text-[11px] text-slate-500">
                Reconcile supplier earnings, commission, platform charges and daily settlement payouts.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => runDailyMutation.mutate()}
            disabled={runDailyMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
          >
            <Play className="h-3.5 w-3.5" />
            Run Daily Settlement Batch
          </button>
        </div>

        <DataTable
          columns={columns}
          data={settlements}
          searchPlaceholder="Search by batch code..."
          recordLabel="Records"
        />
      </div>

      {/* Direct Cash & External UPI Collections */}
      <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3F0] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                Direct Cash &amp; External UPI Collection Reconciliation
              </h2>
              <p className="text-[11px] text-slate-500">
                Reconcile cash/UPI collected by suppliers and automatically offset against platform
                payouts, so no booking is paid twice.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-bold text-[#15803D]">
            {cashRows.length} Records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
              <tr>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Booking ID</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Supplier</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Method</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Collected Amount (₹)</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {cashRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No direct cash or UPI collections pending reconciliation.
                  </td>
                </tr>
              ) : (
                cashRows.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3 font-mono font-bold text-[#059669]">
                      {r.bookingId?.bookingCode ?? 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                        <Truck className="h-3.5 w-3.5 text-slate-400" />
                        {r.supplierId?.businessName ?? 'Supplier'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          r.method.toUpperCase().includes('UPI')
                            ? 'bg-[#EDE9FE] text-[#6D28D9]'
                            : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        {r.method}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0F172A]">
                      {formatCurrencyMinor(r.amountMinor)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        label={r.reconciliationStatus}
                        tone={settlementTone(r.reconciliationStatus)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      {r.reconciliationStatus === 'PENDING' ? (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              reconcileMutation.mutate({ id: r.id, status: 'RECONCILED' })
                            }
                            className="rounded-lg bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#047857]"
                          >
                            Reconcile
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              reconcileMutation.mutate({ id: r.id, status: 'DISPUTED' })
                            }
                            className="rounded-lg bg-[#DC2626] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#B91C1C]"
                          >
                            Dispute
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Done</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const PLAN_BADGE_TONES = [
  'bg-[#DCFCE7] text-[#15803D]',
  'bg-[#FEF3C7] text-[#B45309]',
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#DBEAFE] text-[#1D4ED8]',
  'bg-[#FEE2E2] text-[#B91C1C]',
];

export function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [priceInr, setPriceInr] = useState('1999');
  const [commissionPct, setCommissionPct] = useState('8');
  const [zeroQuota, setZeroQuota] = useState('20');
  const [priorityBoost, setPriorityBoost] = useState('30');

  const { data: plansRes } = useQuery({
    queryKey: ['admin-sub-plans'],
    queryFn: () => adminApi.admin.listSubscriptionPlans(),
  });

  const createPlanMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.createSubscriptionPlan({
        name,
        code: code.toUpperCase(),
        priceMinor: Math.round(Number(priceInr) * 100),
        duration: 'MONTHLY',
        durationDays: 30,
        commissionPercent: Number(commissionPct),
        monthlyBookingQuota: 200,
        zeroCommissionQuota: Number(zeroQuota),
        priorityBoost: Number(priorityBoost),
        benefits: [`${zeroQuota} zero-commission bookings`, 'Priority allocation'],
      }),
    onSuccess: () => {
      setName('');
      setCode('');
      void queryClient.invalidateQueries({ queryKey: ['admin-sub-plans'] });
    },
  });

  const plans = plansRes?.data ?? [];

  const columns: ColumnDef<SubscriptionPlanDTO, unknown>[] = [
    {
      accessorKey: 'code',
      header: 'Code',
      cell: ({ row }) => {
        const tone = PLAN_BADGE_TONES[row.index % PLAN_BADGE_TONES.length];
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}
          >
            <Crown className="h-3 w-3" />
            {row.original.code}
          </span>
        );
      },
    },
    {
      accessorKey: 'name',
      header: 'Plan Name',
      cell: ({ row }) => (
        <span className="font-bold text-[#0F172A]">{row.original.name}</span>
      ),
    },
    {
      header: 'Price',
      cell: ({ row }) => (
        <span className="font-bold text-[#0F172A]">
          {formatCurrencyMinor(row.original.priceMinor)}
        </span>
      ),
    },
    {
      accessorKey: 'duration',
      header: 'Duration',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.duration}
          tone={row.original.duration === 'YEARLY' ? 'purple' : 'blue'}
          dot={false}
        />
      ),
    },
    {
      header: 'Commission %',
      cell: ({ row }) => `${row.original.commissionPercent}%`,
    },
    { accessorKey: 'zeroCommissionQuota', header: 'Zero-Comm Quota' },
    { accessorKey: 'priorityBoost', header: 'Priority Boost' },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createPlanMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscriptions"
        subtitle="Manage subscription plans for suppliers, fleet owners and society packages."
        icon={Crown}
        breadcrumb="Subscriptions"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Plans" value={plans.length} tone="green" icon={Layers} />
        <StatCard
          label="Active Plans"
          value={plans.filter((p) => (p as { isActive?: boolean }).isActive !== false).length}
          tone="blue"
          icon={Users}
        />
        <StatCard
          label="Avg Commission"
          value={`${
            plans.length
              ? Math.round(
                  plans.reduce((s, p) => s + (p.commissionPercent ?? 0), 0) / plans.length
                )
              : 0
          }%`}
          tone="amber"
          icon={RefreshCw}
        />
        <StatCard
          label="Top Plan Price"
          value={formatCurrencyMinor(
            plans.reduce((max, p) => Math.max(max, p.priceMinor ?? 0), 0)
          )}
          tone="purple"
          icon={IndianRupee}
        />
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
      >
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#064E3B] text-white">
            <Plus className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-extrabold text-[#0F172A]">
            Create / Update Subscription Plan
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Plan Name *</label>
            <input
              required
              placeholder="e.g. Premium Supplier"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Plan Code *</label>
            <input
              required
              placeholder="e.g. PREMIUM_MONTHLY"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Price (₹) *</label>
            <input
              required
              type="number"
              value={priceInr}
              onChange={(e) => setPriceInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Commission (%) *
            </label>
            <input
              required
              type="number"
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Zero-Comm Quota *
            </label>
            <input
              required
              type="number"
              value={zeroQuota}
              onChange={(e) => setZeroQuota(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Priority Boost *
            </label>
            <input
              required
              type="number"
              value={priorityBoost}
              onChange={(e) => setPriorityBoost(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={createPlanMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
          >
            <Plus className="h-3.5 w-3.5" /> Create Plan
          </button>
          <button
            type="button"
            onClick={() => {
              setName('');
              setCode('');
              setPriceInr('1999');
              setCommissionPct('8');
              setZeroQuota('20');
              setPriorityBoost('30');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </form>

      <DataTable
        columns={columns}
        data={plans}
        searchPlaceholder="Search plans by name or code..."
        recordLabel="plans"
      />
    </div>
  );
}
