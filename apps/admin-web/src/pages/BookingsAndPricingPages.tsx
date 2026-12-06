import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Download } from 'lucide-react';
import { formatCurrencyMinor, type BookingDTO } from '@tankerseva/shared-types';
import { DataTable } from '../components/DataTable';
import { adminApi, API_BASE_URL, adminTokenStorage } from '../services/api';

export function BookingsControlPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const { data } = useQuery({
    queryKey: ['admin-bookings', statusFilter, typeFilter],
    queryFn: () =>
      adminApi.admin.listBookings({
        page: 1,
        limit: 100,
        status: statusFilter || undefined,
        bookingType: typeFilter || undefined,
      }),
  });

  const autoAllocateMutation = useMutation({
    mutationFn: (bookingItemId: string) => adminApi.admin.autoAllocate(bookingItemId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] }),
  });

  const handleExportCsv = async () => {
    const token = adminTokenStorage.getAccessToken();
    const res = await fetch(`${API_BASE_URL}/admin/reports/bookings.csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bookings-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns: ColumnDef<BookingDTO, unknown>[] = [
    { accessorKey: 'bookingCode', header: 'Booking Code' },
    { accessorKey: 'bookingType', header: 'Mode' },
    { accessorKey: 'waterCategory', header: 'Water' },
    { accessorKey: 'status', header: 'Status' },
    {
      header: 'Total',
      cell: ({ row }) => formatCurrencyMinor(row.original.totalAmountMinor),
    },
    {
      header: 'Items & Allocation',
      cell: ({ row }) => (
        <div className="space-y-1">
          {row.original.items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 text-xs">
              <span>{item.waterCategory} ({item.capacityLiters}L): {item.status}</span>
              {(item.status === 'CONFIRMED' || item.status === 'ESCALATED') && (
                <button
                  type="button"
                  onClick={() => autoAllocateMutation.mutate(item.id)}
                  className="rounded bg-brand-primary px-2 py-0.5 text-[11px] font-semibold text-white"
                >
                  Auto-Dispatch
                </button>
              )}
            </div>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-3">
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">All Types</option>
            <option value="INSTANT">Instant</option>
            <option value="SCHEDULED">Scheduled</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">All Statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="ALLOCATING">Allocating</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="COMPLETED">Completed</option>
            <option value="ESCALATED">Escalated</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          <span>Export CSV</span>
        </button>
      </div>

      <DataTable columns={columns} data={data?.data.items ?? []} searchPlaceholder="Search booking code..." />
    </div>
  );
}

interface PricingRuleRow {
  _id: string;
  waterCategory: string;
  capacityLiters: number;
  basePriceMinor: number;
  perKmChargeMinor: number;
  platformFeeMinor: number;
  effectiveFrom: string;
}

export function PricingPage() {
  const queryClient = useQueryClient();
  const [cityId, setCityId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [waterCategory, setWaterCategory] = useState<'DRINKING' | 'NON_DRINKING'>('DRINKING');
  const [capacityLiters, setCapacityLiters] = useState('5000');
  const [basePriceInr, setBasePriceInr] = useState('1100');
  const [perKmInr, setPerKmInr] = useState('20');
  const [freeKm, setFreeKm] = useState('5');
  const [platformFeeInr, setPlatformFeeInr] = useState('50');
  const [peakMultiplier, setPeakMultiplier] = useState('1');

  const { data: citiesRes } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });
  const cities = citiesRes?.data ?? [];
  const activeCityId = cityId || cities[0]?.id || '';

  const { data: zonesRes } = useQuery({
    queryKey: ['admin-pricing-zones', activeCityId],
    queryFn: () => adminApi.cities.listZones(activeCityId),
    enabled: Boolean(activeCityId),
  });
  const zones = zonesRes?.data ?? [];

  const { data: rulesRes } = useQuery({
    queryKey: ['admin-pricing-rules', cityId],
    queryFn: () => adminApi.admin.listPricingRules(cityId || undefined),
  });

  const createRuleMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.createPricingRule({
        cityId: activeCityId,
        zoneId: zoneId || undefined,
        waterCategory,
        capacityLiters: Number(capacityLiters),
        basePriceMinor: Math.round(Number(basePriceInr) * 100),
        perKmChargeMinor: Math.round(Number(perKmInr) * 100),
        freeDistanceKm: Number(freeKm),
        platformFeeMinor: Math.round(Number(platformFeeInr) * 100),
        peakMultiplier: Number(peakMultiplier),
        effectiveFrom: new Date().toISOString(),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-pricing-rules'] }),
  });

  const columns: ColumnDef<PricingRuleRow, unknown>[] = [
    { accessorKey: 'waterCategory', header: 'Water Category' },
    {
      header: 'Capacity',
      cell: ({ row }) => `${row.original.capacityLiters.toLocaleString()} L`,
    },
    {
      header: 'Base Price',
      cell: ({ row }) => formatCurrencyMinor(row.original.basePriceMinor),
    },
    {
      header: 'Per Km Charge',
      cell: ({ row }) => formatCurrencyMinor(row.original.perKmChargeMinor),
    },
    {
      header: 'Platform Fee',
      cell: ({ row }) => formatCurrencyMinor(row.original.platformFeeMinor),
    },
    {
      header: 'Effective From',
      cell: ({ row }) => new Date(row.original.effectiveFrom).toLocaleDateString(),
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createRuleMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm grid grid-cols-2 sm:grid-cols-4 gap-3">
        <select value={activeCityId} onChange={(e) => { setCityId(e.target.value); setZoneId(''); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All City (Default Rate)</option>
          {zones.map((z) => <option key={z.id} value={z.id}>{z.name} (Zone Rate)</option>)}
        </select>
        <select value={waterCategory} onChange={(e) => setWaterCategory(e.target.value as 'DRINKING' | 'NON_DRINKING')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="DRINKING">Drinking Water</option>
          <option value="NON_DRINKING">Non-Drinking Water</option>
        </select>
        <input type="number" value={capacityLiters} onChange={(e) => setCapacityLiters(e.target.value)} placeholder="Capacity (L)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input type="number" value={basePriceInr} onChange={(e) => setBasePriceInr(e.target.value)} placeholder="Base INR" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input type="number" value={perKmInr} onChange={(e) => setPerKmInr(e.target.value)} placeholder="Per Km INR" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input type="number" value={freeKm} onChange={(e) => setFreeKm(e.target.value)} placeholder="Free Distance Km" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input type="number" value={platformFeeInr} onChange={(e) => setPlatformFeeInr(e.target.value)} placeholder="Platform Fee INR" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input type="number" step="0.1" min="1" max="5" value={peakMultiplier} onChange={(e) => setPeakMultiplier(e.target.value)} placeholder="Peak Multiplier (1.0)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <div className="col-span-2 sm:col-span-4">
          <button type="submit" disabled={createRuleMutation.isPending} className="rounded-lg bg-brand-primary px-5 py-2 text-sm font-semibold text-white">
            Save Pricing Rule
          </button>
        </div>
      </form>

      <DataTable
        columns={columns}
        data={(rulesRes?.data as PricingRuleRow[]) ?? []}
        searchPlaceholder="Search rules..."
      />
    </div>
  );
}
