import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { formatCurrencyMinor, type SettlementDTO, type SubscriptionPlanDTO } from '@tankerseva/shared-types';
import { DataTable } from '../components/DataTable';
import { adminApi } from '../services/api';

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

  const columns: ColumnDef<SettlementDTO, unknown>[] = [
    { accessorKey: 'batchCode', header: 'Batch Code' },
    {
      header: 'Gross',
      cell: ({ row }) => formatCurrencyMinor(row.original.grossBookingMinor),
    },
    {
      header: 'Commission',
      cell: ({ row }) => formatCurrencyMinor(row.original.commissionMinor),
    },
    {
      header: 'Direct Collection Offset',
      cell: ({ row }) => formatCurrencyMinor(row.original.directCollectionOffsetMinor),
    },
    {
      header: 'Net Payable',
      cell: ({ row }) => (
        <span className="font-bold text-[#100C0D]">
          {formatCurrencyMinor(row.original.netPayableMinor)}
        </span>
      ),
    },
    { accessorKey: 'status', header: 'Status' },
    {
      header: 'Action',
      cell: ({ row }) =>
        row.original.status === 'PENDING' ? (
          <button
            type="button"
            onClick={() => payoutMutation.mutate(row.original.id || (row.original as unknown as { _id: string })._id)}
            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
          >
            Approve Payout
          </button>
        ) : (
          <span className="text-xs text-slate-500">{row.original.payoutReference ?? 'Settled'}</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#100C0D]">Wallet & Daily Settlement Reconciliation</h1>
        <button
          type="button"
          onClick={() => runDailyMutation.mutate()}
          disabled={runDailyMutation.isPending}
          className="rounded-xl bg-brand-primary px-4 py-2 text-sm font-semibold text-white"
        >
          Run Daily Settlement Batch
        </button>
      </div>

      {payoutMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {payoutMsg}
        </div>
      )}

      <DataTable columns={columns} data={settlementsRes?.data ?? []} searchPlaceholder="Search batch code..." />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-[#100C0D]">Direct Cash & External UPI Collection Reconciliation</h2>
        <p className="text-xs text-slate-500">
          Direct cash/UPI collected by suppliers is automatically offset against platform payouts so no booking is paid twice.
        </p>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Booking</th>
                <th className="px-3 py-2">Supplier</th>
                <th className="px-3 py-2">Method</th>
                <th className="px-3 py-2">Collected</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(cashRes?.data ?? []).map((row) => {
                const r = row as {
                  id: string;
                  method: string;
                  amountMinor: number;
                  reconciliationStatus: string;
                  bookingId?: { bookingCode?: string };
                  supplierId?: { businessName?: string };
                };
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono font-semibold">{r.bookingId?.bookingCode ?? 'N/A'}</td>
                    <td className="px-3 py-2">{r.supplierId?.businessName ?? 'Supplier'}</td>
                    <td className="px-3 py-2">{r.method}</td>
                    <td className="px-3 py-2 font-bold">{formatCurrencyMinor(r.amountMinor)}</td>
                    <td className="px-3 py-2">{r.reconciliationStatus}</td>
                    <td className="px-3 py-2">
                      {r.reconciliationStatus === 'PENDING' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => reconcileMutation.mutate({ id: r.id, status: 'RECONCILED' })}
                            className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Reconcile
                          </button>
                          <button
                            type="button"
                            onClick={() => reconcileMutation.mutate({ id: r.id, status: 'DISPUTED' })}
                            className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Dispute
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [priceInr, setPriceInr] = useState('1999');
  const [commissionPct, setCommissionPct] = useState('8');
  const [zeroQuota, setZeroQuota] = useState('20');
  const [priorityBoost] = useState('30');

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

  const columns: ColumnDef<SubscriptionPlanDTO, unknown>[] = [
    { accessorKey: 'code', header: 'Code' },
    { accessorKey: 'name', header: 'Plan Name' },
    {
      header: 'Price',
      cell: ({ row }) => formatCurrencyMinor(row.original.priceMinor),
    },
    { accessorKey: 'duration', header: 'Duration' },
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
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm grid grid-cols-2 sm:grid-cols-6 gap-3">
        <input required placeholder="Plan Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input required placeholder="Code (PRO)" value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" />
        <input required type="number" placeholder="Price INR" value={priceInr} onChange={(e) => setPriceInr(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input required type="number" placeholder="Comm %" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input required type="number" placeholder="Zero-Comm Quota" value={zeroQuota} onChange={(e) => setZeroQuota(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <button type="submit" disabled={createPlanMutation.isPending} className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white">
          Create Plan
        </button>
      </form>

      <DataTable columns={columns} data={plansRes?.data ?? []} searchPlaceholder="Search plans..." />
    </div>
  );
}
