import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Edit3, Trash2 } from 'lucide-react';
import { TANKER_CAPACITIES } from '@tankerseva/shared-constants';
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
    {
      header: 'Tanker Spec',
      cell: ({ row }) =>
        row.original.items
          .map(
            (i) =>
              `${i.capacityLiters.toLocaleString('en-IN')} L${i.variant === 'HALF' ? ' (Half)' : ' (Full)'}`
          )
          .join(', '),
    },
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
              <span>
                {item.capacityLiters.toLocaleString('en-IN')} L (
                {item.variant === 'HALF' ? 'Half' : 'Full'}): {item.status}
              </span>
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
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Types</option>
            <option value="INSTANT">Instant</option>
            <option value="SCHEDULED">Scheduled</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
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

      <DataTable
        columns={columns}
        data={data?.data.items ?? []}
        searchPlaceholder="Search booking code..."
      />
    </div>
  );
}

interface PricingRuleRow {
  id: string;
  _id?: string;
  cityId: string;
  zoneId?: string;
  capacityLiters: number;
  title?: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  imageUrl?: string;
  deliveryTimeLabel?: string;
  supportsHalfTanker?: boolean;
  halfBasePriceMinor?: number;
  basePriceMinor: number;
  deliveryChargeMinor?: number;
  perKmChargeMinor: number;
  freeDistanceKm: number;
  platformFeeMinor: number;
  otherChargesMinor?: number;
  peakMultiplier: number;
  peakHourChargeMinor?: number;
  peakHoursLabel?: string;
  isPeakHoursActive?: boolean;
  sortOrder?: number;
  isActive: boolean;
  effectiveFrom: string;
}

export function PricingPage() {
  const queryClient = useQueryClient();
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [cityId, setCityId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [capacityLiters, setCapacityLiters] = useState('6000');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [badge, setBadge] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [deliveryTimeLabel, setDeliveryTimeLabel] = useState('30 - 45 mins');
  const [supportsHalfTanker, setSupportsHalfTanker] = useState(true);
  const [basePriceInr, setBasePriceInr] = useState('1450');
  const [halfPriceInr, setHalfPriceInr] = useState('900');
  const [deliveryChargeInr, setDeliveryChargeInr] = useState('0');
  const [perKmInr, setPerKmInr] = useState('35');
  const [freeKm, setFreeKm] = useState('5');
  const [platformFeeInr, setPlatformFeeInr] = useState('50');
  const [otherChargesInr, setOtherChargesInr] = useState('0');
  const [peakMultiplier, setPeakMultiplier] = useState('1');
  const [peakHourChargeInr, setPeakHourChargeInr] = useState('0');
  const [peakHoursLabel, setPeakHoursLabel] = useState('7 AM – 10 AM & 6 PM – 9 PM');
  const [isPeakHoursActive, setIsPeakHoursActive] = useState(false);
  const [sortOrder, setSortOrder] = useState('1');
  const [savedBanner, setSavedBanner] = useState('');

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

  const resetForm = () => {
    setEditingRuleId(null);
    setZoneId('');
    setCapacityLiters('6000');
    setTitle('');
    setSubtitle('');
    setDescription('');
    setBadge('');
    setImageUrl('');
    setDeliveryTimeLabel('30 - 45 mins');
    setSupportsHalfTanker(true);
    setBasePriceInr('1450');
    setHalfPriceInr('900');
    setDeliveryChargeInr('0');
    setPerKmInr('35');
    setFreeKm('5');
    setPlatformFeeInr('50');
    setOtherChargesInr('0');
    setPeakMultiplier('1');
    setPeakHourChargeInr('0');
    setPeakHoursLabel('7 AM – 10 AM & 6 PM – 9 PM');
    setIsPeakHoursActive(false);
    setSortOrder('1');
  };

  const saveRuleMutation = useMutation({
    mutationFn: () => {
      const cap = Number(capacityLiters);
      const payload = {
        cityId: activeCityId,
        zoneId: zoneId || undefined,
        waterCategory: 'STANDARD' as const,
        capacityLiters: cap,
        title: title.trim() || undefined,
        subtitle: subtitle.trim() || undefined,
        description: description.trim() || undefined,
        badge: badge.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
        deliveryTimeLabel: deliveryTimeLabel.trim() || '30 - 45 mins',
        supportsHalfTanker: cap >= 6000 ? supportsHalfTanker : false,
        halfBasePriceMinor:
          cap >= 6000 && supportsHalfTanker
            ? Math.round(Number(halfPriceInr || 0) * 100)
            : undefined,
        basePriceMinor: Math.round(Number(basePriceInr || 0) * 100),
        deliveryChargeMinor: Math.round(Number(deliveryChargeInr || 0) * 100),
        perKmChargeMinor: Math.round(Number(perKmInr || 0) * 100),
        freeDistanceKm: Number(freeKm || 0),
        platformFeeMinor: Math.round(Number(platformFeeInr || 0) * 100),
        otherChargesMinor: Math.round(Number(otherChargesInr || 0) * 100),
        peakMultiplier: Number(peakMultiplier || 1),
        peakHourChargeMinor: Math.round(Number(peakHourChargeInr || 0) * 100),
        peakHoursLabel: peakHoursLabel.trim() || undefined,
        isPeakHoursActive,
        sortOrder: Number(sortOrder || 0),
        isActive: true,
        effectiveFrom: new Date().toISOString(),
      };
      if (editingRuleId) {
        return adminApi.admin.updatePricingRule(editingRuleId, payload);
      }
      return adminApi.admin.createPricingRule(payload);
    },
    onSuccess: () => {
      setSavedBanner(
        editingRuleId
          ? 'Tanker catalog & pricing rule updated — live on App & Website now.'
          : 'New tanker catalog & pricing rule created — live on App & Website now.'
      );
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['admin-pricing-rules'] });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (row: PricingRuleRow) =>
      adminApi.admin.updatePricingRule(row.id || row._id || '', { isActive: !row.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-pricing-rules'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (ruleId: string) => adminApi.admin.deletePricingRule(ruleId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-pricing-rules'] }),
  });

  const loadIntoForm = (row: PricingRuleRow) => {
    setEditingRuleId(row.id || row._id || null);
    setCityId(row.cityId);
    setZoneId(row.zoneId ?? '');
    setCapacityLiters(String(row.capacityLiters));
    setTitle(row.title ?? '');
    setSubtitle(row.subtitle ?? '');
    setDescription(row.description ?? '');
    setBadge(row.badge ?? '');
    setImageUrl(row.imageUrl ?? '');
    setDeliveryTimeLabel(row.deliveryTimeLabel ?? '30 - 45 mins');
    setSupportsHalfTanker(Boolean(row.supportsHalfTanker));
    setBasePriceInr(String((row.basePriceMinor ?? 0) / 100));
    setHalfPriceInr(String((row.halfBasePriceMinor ?? Math.round((row.basePriceMinor ?? 0) * 0.6)) / 100));
    setDeliveryChargeInr(String((row.deliveryChargeMinor ?? 0) / 100));
    setPerKmInr(String((row.perKmChargeMinor ?? 0) / 100));
    setFreeKm(String(row.freeDistanceKm ?? 5));
    setPlatformFeeInr(String((row.platformFeeMinor ?? 0) / 100));
    setOtherChargesInr(String((row.otherChargesMinor ?? 0) / 100));
    setPeakMultiplier(String(row.peakMultiplier ?? 1));
    setPeakHourChargeInr(String((row.peakHourChargeMinor ?? 0) / 100));
    setPeakHoursLabel(row.peakHoursLabel ?? '7 AM – 10 AM & 6 PM – 9 PM');
    setIsPeakHoursActive(Boolean(row.isPeakHoursActive));
    setSortOrder(String(row.sortOrder ?? 0));
    setSavedBanner('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cityNameMap = new Map(cities.map((c) => [c.id, c.name]));

  const columns: ColumnDef<PricingRuleRow, unknown>[] = [
    {
      header: 'Tanker Size & Display',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          {row.original.imageUrl ? (
            <img
              src={row.original.imageUrl}
              alt={row.original.title || ''}
              className="h-10 w-12 rounded-lg object-cover border border-slate-200"
            />
          ) : (
            <div className="h-10 w-12 rounded-lg bg-[#D8F5F0] flex items-center justify-center text-[10px] font-bold text-[#123456]">
              {row.original.capacityLiters / 1000} KL
            </div>
          )}
          <div>
            <div className="font-bold text-[#123456]">
              {row.original.capacityLiters.toLocaleString('en-IN')} L{' '}
              {row.original.badge && (
                <span className="ml-1 rounded-full bg-[#D8F5F0] px-2 py-0.5 text-[10px] font-bold text-[#009F9A]">
                  {row.original.badge}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-600">{row.original.title || 'Water Tanker'}</div>
            <div className="text-[11px] text-slate-400">
              {cityNameMap.get(row.original.cityId) || 'City'} · ETA:{' '}
              {row.original.deliveryTimeLabel || '30 - 45 mins'}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Full / Half Base Price',
      cell: ({ row }) => (
        <div className="text-xs space-y-0.5">
          <div className="font-bold text-[#123456]">
            Full: {formatCurrencyMinor(row.original.basePriceMinor)}
          </div>
          {row.original.supportsHalfTanker && row.original.halfBasePriceMinor ? (
            <div className="text-[#0878C9] font-semibold">
              Half: {formatCurrencyMinor(row.original.halfBasePriceMinor)}
            </div>
          ) : (
            <div className="text-slate-400">Full Only</div>
          )}
        </div>
      ),
    },
    {
      header: 'Delivery & Platform',
      cell: ({ row }) => (
        <div className="text-xs text-slate-600 space-y-0.5">
          <div>
            Delivery: {formatCurrencyMinor(row.original.deliveryChargeMinor ?? 0)} +{' '}
            {formatCurrencyMinor(row.original.perKmChargeMinor)}/km (&gt;{row.original.freeDistanceKm}km)
          </div>
          <div>Platform Fee: {formatCurrencyMinor(row.original.platformFeeMinor)}</div>
        </div>
      ),
    },
    {
      header: 'Peak Hour Charge',
      cell: ({ row }) => (
        <div className="text-xs">
          <div>
            {row.original.peakMultiplier}x · +{formatCurrencyMinor(row.original.peakHourChargeMinor ?? 0)}
          </div>
          <span
            className={`inline-block mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
              row.original.isPeakHoursActive
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {row.original.isPeakHoursActive ? 'Peak Active' : 'Normal Hours'}
          </span>
        </div>
      ),
    },
    {
      header: 'Status & Actions',
      cell: ({ row }) => {
        const rid = row.original.id || row.original._id || '';
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleActiveMutation.mutate(row.original)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                row.original.isActive
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {row.original.isActive ? 'Active' : 'Paused'}
            </button>
            <button
              type="button"
              onClick={() => loadIntoForm(row.original)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3 w-3" /> Edit
            </button>
            <button
              type="button"
              onClick={() => deleteMutation.mutate(rid)}
              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
              title="Delete Rule"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      },
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveRuleMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#D9E8EF] bg-[#F2FAFD] p-5">
        <h1 className="text-xl font-bold text-[#123456]">
          Tanker Catalog, Dynamic Pricing, Delivery &amp; Peak Hour Controls
        </h1>
        <p className="mt-1 text-xs text-slate-600">
          Everything configured here (3,000 L / 6,000 L Half &amp; Full / 10,000 L Half &amp; Full,
          prices, card titles, images, delivery times, delivery charges, platform fees, and peak
          hour charges) syncs identically to both the <strong>Customer App</strong> and{' '}
          <strong>Customer Website</strong>.
        </p>
      </div>

      {savedBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {savedBanner}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#123456]">
            {editingRuleId ? 'Edit Existing Tanker Pricing Rule' : 'Create / Update Tanker Rule'}
          </h2>
          {editingRuleId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">City</label>
            <select
              value={activeCityId}
              onChange={(e) => {
                setCityId(e.target.value);
                setZoneId('');
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Zone (Optional)</label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All City (Default Rate)</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} (Zone Rate)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tanker Size</label>
            <select
              value={capacityLiters}
              onChange={(e) => {
                const next = e.target.value;
                setCapacityLiters(next);
                setSupportsHalfTanker(Number(next) >= 6000);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {TANKER_CAPACITIES.map((c) => (
                <option key={c.liters} value={String(c.liters)}>
                  {c.liters.toLocaleString('en-IN')} L ({c.liters / 1000} KL)
                  {c.supportsHalf ? ' · Half / Full' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Delivery Time (ETA)</label>
            <input
              value={deliveryTimeLabel}
              onChange={(e) => setDeliveryTimeLabel(e.target.value)}
              placeholder="e.g. 30 - 45 mins"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Tanker Base Price (₹)</label>
            <input
              type="number"
              required
              value={basePriceInr}
              onChange={(e) => setBasePriceInr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Half Tanker Base Price (₹)
            </label>
            <input
              type="number"
              disabled={!supportsHalfTanker || Number(capacityLiters) < 6000}
              value={halfPriceInr}
              onChange={(e) => setHalfPriceInr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Base Delivery Charge (₹)</label>
            <input
              type="number"
              value={deliveryChargeInr}
              onChange={(e) => setDeliveryChargeInr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Platform Fee (₹)</label>
            <input
              type="number"
              value={platformFeeInr}
              onChange={(e) => setPlatformFeeInr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Per Km Extra Charge (₹)</label>
            <input
              type="number"
              value={perKmInr}
              onChange={(e) => setPerKmInr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Free Distance Radius (km)</label>
            <input
              type="number"
              value={freeKm}
              onChange={(e) => setFreeKm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Peak Hour Multiplier</label>
            <input
              type="number"
              step="0.1"
              min="1"
              max="5"
              value={peakMultiplier}
              onChange={(e) => setPeakMultiplier(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Peak Hour Flat Charge (₹)</label>
            <input
              type="number"
              value={peakHourChargeInr}
              onChange={(e) => setPeakHourChargeInr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Card Title (App &amp; Web)</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 6 KL Water Tanker (6,000 L)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Short Subtitle</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ideal for homes & villas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Highlight Badge</label>
            <input
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="MOST BOOKED / BESTSELLER"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tanker Card Image URL</label>
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Card Description</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Verified water supply with measured volume, live GPS & Gate PIN."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Peak Hours Label</label>
            <input
              value={peakHoursLabel}
              onChange={(e) => setPeakHoursLabel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            {Number(capacityLiters) >= 6000 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={supportsHalfTanker}
                  onChange={(e) => setSupportsHalfTanker(e.target.checked)}
                />
                Enable Half / Full Tanker Variant
              </label>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isPeakHoursActive}
                onChange={(e) => setIsPeakHoursActive(e.target.checked)}
              />
              Apply Peak Hour Flat Charge Now
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saveRuleMutation.isPending || !activeCityId}
            className="rounded-xl bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            {saveRuleMutation.isPending
              ? 'Saving...'
              : editingRuleId
                ? 'Update Tanker Pricing & Details'
                : 'Save New Tanker Pricing Rule'}
          </button>
        </div>
      </form>

      <DataTable
        columns={columns}
        data={(rulesRes?.data as PricingRuleRow[]) ?? []}
        searchPlaceholder="Search tanker rules..."
      />
    </div>
  );
}
