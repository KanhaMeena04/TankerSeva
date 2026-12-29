import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  Layers,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Tag,
  Trash2,
  Truck,
  XCircle,
  Zap,
} from 'lucide-react';
import { TANKER_CAPACITIES } from '@tankerseva/shared-constants';
import { formatCurrencyMinor, type BookingDTO } from '@tankerseva/shared-types';
import { HeroBanner, PageHeader, StatCard, StatusPill, type PillTone } from '../components/AdminUi';
import { BookingDetailDrawer } from '../components/BookingDetailDrawer';
import { DataTable } from '../components/DataTable';
import { ImageUploadField } from '../components/ImageUploadField';
import { adminApi, adminHttpClient, API_BASE_URL, adminTokenStorage } from '../services/api';

function bookingStatusTone(status: string): PillTone {
  const s = status.toUpperCase();
  if (s === 'COMPLETED' || s === 'CONFIRMED') return 'green';
  if (s === 'ALLOCATING' || s === 'IN_TRANSIT' || s === 'DRIVER_ASSIGNED') return 'blue';
  if (s === 'PENDING' || s === 'ESCALATED') return 'amber';
  if (s === 'CANCELLED') return 'rose';
  return 'slate';
}

export function BookingsControlPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<BookingDTO | null>(null);
  const [activeTab, setActiveTab] = useState<'BOOKINGS' | 'BIDS'>('BOOKINGS');
  const [bidToast, setBidToast] = useState<string | null>(null);
  const [openBidBooking, setOpenBidBooking] = useState<BookingDTO | null>(null);
  const [openBidRateRupees, setOpenBidRateRupees] = useState('');
  const [openBidLocality, setOpenBidLocality] = useState('');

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

  const { data: bidsRes } = useQuery({
    queryKey: ['admin-all-bids'],
    queryFn: () =>
      adminHttpClient.get<
        Array<{
          id: string;
          bookingId: string;
          bookingCode: string;
          bookingType: string;
          bookingStatus: string;
          deliveryAddress: string;
          supplierId: string;
          supplierName: string;
          ownerName: string;
          supplierMobile: string;
          proposedRateMinor: number;
          customerAmountMinor?: number;
          platformMarginMinor?: number;
          isLowestBid?: boolean;
          notes: string;
          status: string;
        }>
      >('/admin/bids'),
  });
  const bidsList = bidsRes?.data ?? [];

  const urgentUnassignedScheduled = (data?.data?.items ?? []).filter((b: BookingDTO) => {
    if (b.bookingType !== 'SCHEDULED') return false;
    if (['PAYMENT_PENDING', 'CANCELLED', 'COMPLETED', 'DELIVERED'].includes(b.status)) return false;
    if (b.items?.[0]?.supplierSnapshot?.businessName) return false;
    const slotAt = (b as { scheduledSlotStartAt?: string }).scheduledSlotStartAt;
    if (!slotAt) return false;
    return new Date(slotAt).getTime() - Date.now() <= 2 * 3600 * 1000;
  });

  const approveBidMutation = useMutation({
    mutationFn: ({ bookingId, bidId }: { bookingId: string; bidId: string }) =>
      adminHttpClient.post(`/admin/bookings/${bookingId}/bids/${bidId}/approve`, {}),
    onSuccess: () => {
      setBidToast('Bid approved & booking assigned to Supplier! Notification sent.');
      setTimeout(() => setBidToast(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-all-bids'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    },
  });

  const rejectBidMutation = useMutation({
    mutationFn: ({ bookingId, bidId }: { bookingId: string; bidId: string }) =>
      adminHttpClient.post(`/admin/bookings/${bookingId}/bids/${bidId}/reject`, {}),
    onSuccess: () => {
      setBidToast('Bid rejected.');
      setTimeout(() => setBidToast(null), 3000);
      void queryClient.invalidateQueries({ queryKey: ['admin-all-bids'] });
    },
  });

  const autoAllocateMutation = useMutation({
    mutationFn: (bookingItemId: string) => adminApi.admin.autoAllocate(bookingItemId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] }),
  });

  const openBidMutation = useMutation({
    mutationFn: ({
      bookingId,
      customBidRateMinor,
      targetLocality,
    }: {
      bookingId: string;
      customBidRateMinor?: number;
      targetLocality?: string;
    }) =>
      adminHttpClient.post(`/admin/bookings/${bookingId}/open-bid`, {
        customBidRateMinor,
        targetLocality,
      }),
    onSuccess: () => {
      setOpenBidBooking(null);
      setBidToast('Scheduled booking opened for verified suppliers to bid!');
      setTimeout(() => setBidToast(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    },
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

  const rows = data?.data.items ?? [];
  const totalCount = rows.length;
  const confirmedCount = rows.filter((b) => b.status === 'CONFIRMED').length;
  const inProgressCount = rows.filter((b) =>
    ['ALLOCATING', 'IN_TRANSIT', 'DRIVER_ASSIGNED'].includes(b.status)
  ).length;
  const cancelledCount = rows.filter((b) => b.status === 'CANCELLED').length;
  const pct = (n: number) => (totalCount ? `${((n / totalCount) * 100).toFixed(1)}%` : '0%');

  const columns: ColumnDef<BookingDTO, unknown>[] = [
    {
      accessorKey: 'bookingCode',
      header: 'Booking Code',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setSelectedBooking(row.original)}
          className="font-mono text-xs font-extrabold text-[#059669] hover:underline"
        >
          {row.original.bookingCode}
        </button>
      ),
    },
    {
      accessorKey: 'bookingType',
      header: 'Mode',
      cell: ({ row }) =>
        row.original.bookingType === 'INSTANT' ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
            <Zap className="h-3 w-3" /> Instant
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
            <Calendar className="h-3 w-3" /> Scheduled
          </span>
        ),
    },
    {
      header: 'Tanker Spec',
      cell: ({ row }) =>
        row.original.items.length > 0
          ? row.original.items
              .map(
                (i) =>
                  `${i.capacityLiters.toLocaleString('en-IN')} L${i.variant === 'HALF' ? ' (Half)' : ' (Full)'}`
              )
              .join(', ')
          : '—',
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.status.replace(/_/g, ' ')}
          tone={bookingStatusTone(row.original.status)}
        />
      ),
    },
    {
      header: 'Total (₹)',
      cell: ({ row }) => (
        <span className="font-bold text-[#0F172A]">
          {formatCurrencyMinor(row.original.totalAmountMinor)}
        </span>
      ),
    },
    {
      header: 'Items & Allocation',
      cell: ({ row }) =>
        row.original.items.length === 0 ? (
          <span className="text-slate-400">—</span>
        ) : (
          <div className="space-y-1">
            {row.original.items.map((item) => (
              <div key={item.id} className="flex items-center gap-2 text-[11px]">
                <span className="rounded-full bg-[#E8F6EE] px-2.5 py-0.5 font-semibold text-[#065F46]">
                  {item.capacityLiters.toLocaleString('en-IN')} L (
                  {item.variant === 'HALF' ? 'Half' : 'Full'}): {item.status}
                </span>
                {(item.status === 'CONFIRMED' || item.status === 'ESCALATED') && (
                  <button
                    type="button"
                    onClick={() => autoAllocateMutation.mutate(item.id)}
                    className="rounded-lg bg-[#064E3B] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#053E2F]"
                  >
                    Auto-Dispatch
                  </button>
                )}
              </div>
            ))}
          </div>
        ),
    },
    {
      header: 'Booking Date',
      cell: ({ row }) => {
        const dt = (row.original as unknown as { createdAt?: string }).createdAt;
        return dt ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {new Date(dt).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        ) : (
          '—'
        );
      },
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          {row.original.bookingType === 'SCHEDULED' &&
            !['PAYMENT_PENDING', 'CANCELLED', 'COMPLETED'].includes(row.original.status) &&
            !row.original.items?.[0]?.supplierSnapshot?.businessName && (
              <button
                type="button"
                onClick={() => {
                  setOpenBidBooking(row.original);
                  setOpenBidRateRupees(
                    String(Math.round((row.original.totalAmountMinor || 0) / 100))
                  );
                  setOpenBidLocality(row.original.deliveryAddress?.localityName || '');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-amber-600"
              >
                <Zap className="h-3.5 w-3.5" />
                Place Bid
              </button>
            )}
          <button
            type="button"
            onClick={() => setSelectedBooking(row.original)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#064E3B] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-[#053E2F]"
          >
            <Eye className="h-3.5 w-3.5" />
            View / Assign
          </button>
          <button
            type="button"
            onClick={() => setSelectedBooking(row.original)}
            title="View & Download / Send Invoice"
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#064E3B] transition hover:bg-[#EAFBF1]"
          >
            <FileText className="h-3.5 w-3.5" />
            Invoice
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings & Dispatch"
        subtitle="Manage, track, and dispatch all water tanker bookings in real time."
        icon={CalendarCheck2}
        breadcrumb="Bookings & Dispatch"
        actions={
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Bookings" value={totalCount} tone="green" icon={CalendarCheck2} />
        <StatCard
          label="Confirmed"
          value={confirmedCount}
          badge={pct(confirmedCount)}
          tone="blue"
          icon={CheckCircle2}
        />
        <StatCard
          label="In Progress"
          value={inProgressCount}
          badge={pct(inProgressCount)}
          tone="amber"
          icon={Truck}
        />
        <StatCard
          label="Cancelled"
          value={cancelledCount}
          badge={pct(cancelledCount)}
          tone="rose"
          icon={XCircle}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('BOOKINGS')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === 'BOOKINGS'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          All Bookings &amp; Dispatch ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('BIDS')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === 'BIDS'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Supplier Bids &amp; Assignment ({bidsList.length})
        </button>
      </div>

      {bidToast && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#064E3B]">
          {bidToast}
        </div>
      )}

      {urgentUnassignedScheduled.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          Urgent Dispatch Alert: {urgentUnassignedScheduled.length} scheduled booking
          {urgentUnassignedScheduled.length > 1 ? 's' : ''} (
          {urgentUnassignedScheduled.map((b) => `#${b.bookingCode}`).join(', ')}) are within 2 hours of
          delivery slot without a supplier. Bidding auto-closed — please assign a supplier manually!
        </div>
      )}

      {activeTab === 'BIDS' ? (
        <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Booking</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Customer Location</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Supplier</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Bid Price</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {bidsList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No supplier bids submitted yet.
                    </td>
                  </tr>
                ) : (
                  bidsList.map((bid) => (
                    <tr key={bid.id} className="hover:bg-[#F5FBF8]">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-[#059669]">{bid.bookingCode}</div>
                        <div className="text-[11px] text-slate-500">{bid.bookingType}</div>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-600">
                        {bid.deliveryAddress}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#0F172A]">{bid.supplierName}</div>
                        <div className="text-[11px] text-slate-500">
                          {bid.ownerName} · {bid.supplierMobile}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-extrabold text-[#0F172A]">
                            {formatCurrencyMinor(bid.proposedRateMinor)}
                          </span>
                          {bid.isLowestBid && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                              Lowest Bid
                            </span>
                          )}
                        </div>
                        {typeof bid.customerAmountMinor === 'number' && bid.customerAmountMinor > 0 && (
                          <div className="mt-0.5 text-[10.5px] font-semibold text-slate-500">
                            Customer: {formatCurrencyMinor(bid.customerAmountMinor)} ·{' '}
                            <span
                              className={
                                (bid.platformMarginMinor ?? 0) >= 0
                                  ? 'text-emerald-700 font-bold'
                                  : 'text-rose-600 font-bold'
                              }
                            >
                              Margin: {formatCurrencyMinor(bid.platformMarginMinor ?? 0)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill
                          label={bid.status}
                          tone={
                            bid.status === 'APPROVED'
                              ? 'green'
                              : bid.status === 'REJECTED'
                                ? 'rose'
                                : 'amber'
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        {bid.status === 'PENDING' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={approveBidMutation.isPending}
                              onClick={() =>
                                approveBidMutation.mutate({
                                  bookingId: bid.bookingId,
                                  bidId: bid.id,
                                })
                              }
                              className="rounded-lg bg-[#064E3B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#053E2F]"
                            >
                              Approve &amp; Assign
                            </button>
                            <button
                              type="button"
                              disabled={rejectBidMutation.isPending}
                              onClick={() =>
                                rejectBidMutation.mutate({
                                  bookingId: bid.bookingId,
                                  bidId: bid.id,
                                })
                              }
                              className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-100"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="Search by booking code, customer, mobile..."
        recordLabel="Records"
        toolbar={
          <div className="flex flex-wrap gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="">All Types</option>
              <option value="INSTANT">Instant</option>
              <option value="SCHEDULED">Scheduled</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
            >
              <option value="">All Statuses</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="ALLOCATING">Allocating</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="COMPLETED">Completed</option>
              <option value="ESCALATED">Escalated</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        }
      />
      )}

      <BookingDetailDrawer
        bookingId={selectedBooking?.id ?? null}
        initialBooking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
      />

      {/* Open Scheduled Booking for Supplier Bidding Modal */}
      {openBidBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Open Scheduled Booking for Supplier Bid
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              #{openBidBooking.bookingCode} · Customer Amount:{' '}
              {formatCurrencyMinor(openBidBooking.totalAmountMinor)}
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Custom Target Bid Rate for Suppliers (₹)
                </label>
                <input
                  type="number"
                  value={openBidRateRupees}
                  onChange={(e) => setOpenBidRateRupees(e.target.value)}
                  placeholder="e.g. 1200"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Target Location / Area (optional — leave blank for all verified suppliers in city)
                </label>
                <input
                  type="text"
                  value={openBidLocality}
                  onChange={(e) => setOpenBidLocality(e.target.value)}
                  placeholder="e.g. Vijay Nagar, Indore"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpenBidBooking(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={openBidMutation.isPending}
                onClick={() => {
                  const rupees = Number(openBidRateRupees);
                  openBidMutation.mutate({
                    bookingId: openBidBooking.id,
                    customBidRateMinor: rupees > 0 ? Math.round(rupees * 100) : undefined,
                    targetLocality: openBidLocality.trim() || undefined,
                  });
                }}
                className="rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
              >
                {openBidMutation.isPending ? 'Publishing...' : 'Place Bid to Suppliers'}
              </button>
            </div>
          </div>
        </div>
      )}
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
  const [customCapacityLiters, setCustomCapacityLiters] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [badge, setBadge] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [deliveryTimeLabel, setDeliveryTimeLabel] = useState('30 - 45 mins');
  const [supportsHalfTanker, setSupportsHalfTanker] = useState(true);
  const [basePriceInr, setBasePriceInr] = useState('');
  const [halfPriceInr, setHalfPriceInr] = useState('');
  const [deliveryChargeInr, setDeliveryChargeInr] = useState('');
  const [perKmInr, setPerKmInr] = useState('');
  const [freeKm, setFreeKm] = useState('');
  const [platformFeeInr, setPlatformFeeInr] = useState('');
  const [otherChargesInr, setOtherChargesInr] = useState('');
  const [peakMultiplier, setPeakMultiplier] = useState('1');
  const [peakHourChargeInr, setPeakHourChargeInr] = useState('');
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
  const rules = (rulesRes?.data as PricingRuleRow[]) ?? [];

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
    setBasePriceInr('');
    setHalfPriceInr('');
    setDeliveryChargeInr('');
    setPerKmInr('');
    setFreeKm('');
    setPlatformFeeInr('');
    setOtherChargesInr('');
    setPeakMultiplier('1');
    setPeakHourChargeInr('');
    setPeakHoursLabel('7 AM – 10 AM & 6 PM – 9 PM');
    setIsPeakHoursActive(false);
    setSortOrder('1');
  };

  const saveRuleMutation = useMutation({
    mutationFn: () => {
      const cap =
        capacityLiters === '__CUSTOM__'
          ? Number(customCapacityLiters)
          : Number(capacityLiters);
      if (!Number.isFinite(cap) || cap < 500) {
        throw new Error('Please enter a valid tanker capacity (min 500 L)');
      }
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
    setHalfPriceInr(
      String((row.halfBasePriceMinor ?? Math.round((row.basePriceMinor ?? 0) * 0.6)) / 100)
    );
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
  const distinctSizes = new Set(rules.map((r) => r.capacityLiters)).size || 3;
  const peakRulesCount = rules.filter((r) => r.isPeakHoursActive).length;
  const defaultPlatformFee = rules[0]?.platformFeeMinor ?? 5000;

  const columns: ColumnDef<PricingRuleRow, unknown>[] = [
    {
      header: 'Tanker Size & Display',
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          {row.original.imageUrl ? (
            <img
              src={row.original.imageUrl}
              alt={row.original.title || ''}
              className="h-10 w-12 rounded-xl border border-[#DCE6E2] object-cover"
            />
          ) : (
            <div className="flex h-10 w-12 items-center justify-center rounded-xl bg-[#E8F6EE] text-[11px] font-extrabold text-[#064E3B]">
              {row.original.capacityLiters / 1000} KL
            </div>
          )}
          <div>
            <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
              {row.original.capacityLiters.toLocaleString('en-IN')} L
              {row.original.badge && (
                <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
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
        <div className="space-y-0.5 text-xs">
          <div className="font-bold text-[#0F172A]">
            Full: {formatCurrencyMinor(row.original.basePriceMinor)}
          </div>
          {row.original.supportsHalfTanker && row.original.halfBasePriceMinor ? (
            <div className="font-semibold text-[#059669]">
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
        <div className="space-y-0.5 text-xs text-slate-600">
          <div>
            Delivery: {formatCurrencyMinor(row.original.deliveryChargeMinor ?? 0)} +{' '}
            {formatCurrencyMinor(row.original.perKmChargeMinor)}/km (&gt;
            {row.original.freeDistanceKm}km)
          </div>
          <div>Platform Fee: {formatCurrencyMinor(row.original.platformFeeMinor)}</div>
        </div>
      ),
    },
    {
      header: 'Peak Hour Charge',
      cell: ({ row }) => (
        <div className="text-xs">
          <div className="font-semibold text-[#0F172A]">
            {row.original.peakMultiplier}x +{' '}
            {formatCurrencyMinor(row.original.peakHourChargeMinor ?? 0)}
          </div>
          <span
            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
              row.original.isPeakHoursActive
                ? 'bg-[#FEF3C7] text-[#B45309]'
                : 'bg-[#DBEAFE] text-[#1D4ED8]'
            }`}
          >
            {row.original.isPeakHoursActive ? 'Peak Active' : 'Normal Hours'}
          </span>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => toggleActiveMutation.mutate(row.original)}
          className="focus:outline-none"
        >
          <StatusPill
            label={row.original.isActive ? 'Active' : 'Paused'}
            tone={row.original.isActive ? 'green' : 'slate'}
          />
        </button>
      ),
    },
    {
      header: 'Actions',
      cell: ({ row }) => {
        const rid = row.original.id || row.original._id || '';
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => loadIntoForm(row.original)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3 w-3" /> Edit
            </button>
            <button
              type="button"
              onClick={() => deleteMutation.mutate(rid)}
              className="rounded-lg border border-rose-100 bg-rose-50/70 p-1.5 text-rose-500 hover:bg-rose-100"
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
    <div className="space-y-5">
      <PageHeader
        title="Pricing Rules"
        subtitle="Configure tanker catalog, dynamic pricing, delivery and peak hour controls."
        icon={Tag}
        breadcrumb="Pricing Rules"
      />

      <HeroBanner
        title="Tanker Catalog, Dynamic Pricing, Delivery & Peak Hour Controls"
        subtitle="Everything configured here (3,000 L / 6,000 L Half & Full / 10,000 L Half & Full, prices, card titles, images, delivery times, delivery charges, platform fees, and peak hour charges) syncs identically to both the Customer App and Customer Website."
        icon={Settings}
        variant="tanker"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Rules" value={rules.length} tone="green" icon={Layers} />
        <StatCard
          label="Tanker Sizes"
          value={distinctSizes}
          sub="3,000 L, 6,000 L, 10,000 L"
          tone="blue"
          icon={Truck}
        />
        <StatCard
          label="Peak Hour Rules"
          value={peakRulesCount}
          sub="Active peak rules"
          tone="amber"
          icon={Clock}
        />
        <StatCard
          label="Platform Fee"
          value={formatCurrencyMinor(defaultPlatformFee)}
          sub="Default"
          tone="purple"
          icon={IndianRupee}
        />
      </div>

      {savedBanner && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-3 text-xs font-semibold text-[#065F46]">
          {savedBanner}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#064E3B] text-white">
              <Plus className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-extrabold text-[#0F172A]">
              {editingRuleId ? 'Edit Existing Tanker Pricing Rule' : 'Create / Update Tanker Rule'}
            </h2>
          </div>
          {editingRuleId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-[#DCE6E2] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">City *</label>
            <select
              value={activeCityId}
              onChange={(e) => {
                setCityId(e.target.value);
                setZoneId('');
              }}
              className="w-full rounded-xl px-3 py-2 text-xs"
            >
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Zone (Optional)</label>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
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
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tanker Size *</label>
            <select
              value={capacityLiters}
              onChange={(e) => {
                const next = e.target.value;
                setCapacityLiters(next);
                if (next !== '__CUSTOM__') {
                  setSupportsHalfTanker(Number(next) >= 6000);
                }
              }}
              className="w-full rounded-xl px-3 py-2 text-xs"
            >
              {TANKER_CAPACITIES.map((c) => (
                <option key={c.liters} value={String(c.liters)}>
                  {c.liters.toLocaleString('en-IN')} L ({c.liters / 1000} KL)
                  {c.supportsHalf ? ' – Half / Full' : ''}
                </option>
              ))}
              <option value="__CUSTOM__">+ Add Custom Size (Liters)</option>
            </select>
            {capacityLiters === '__CUSTOM__' && (
              <input
                type="number"
                min={500}
                required
                placeholder="Enter liters (e.g. 12000)"
                value={customCapacityLiters}
                onChange={(e) => {
                  setCustomCapacityLiters(e.target.value);
                  setSupportsHalfTanker(Number(e.target.value) >= 6000);
                }}
                className="mt-2 w-full rounded-xl px-3 py-2 text-xs"
              />
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Delivery Time (ETA) *
            </label>
            <input
              value={deliveryTimeLabel}
              onChange={(e) => setDeliveryTimeLabel(e.target.value)}
              placeholder="30 - 45 mins"
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Full Tanker Base Price (₹) *
            </label>
            <input
              type="number"
              required
              value={basePriceInr}
              onChange={(e) => setBasePriceInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Half Tanker Base Price (₹) *
            </label>
            <input
              type="number"
              disabled={!supportsHalfTanker || Number(capacityLiters) < 6000}
              value={halfPriceInr}
              onChange={(e) => setHalfPriceInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs disabled:bg-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Base Delivery Charge (₹)
            </label>
            <input
              type="number"
              value={deliveryChargeInr}
              onChange={(e) => setDeliveryChargeInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Platform Fee (₹)
            </label>
            <input
              type="number"
              value={platformFeeInr}
              onChange={(e) => setPlatformFeeInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Per Km Extra Charge (₹)
            </label>
            <input
              type="number"
              value={perKmInr}
              onChange={(e) => setPerKmInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Free Distance Radius (km)
            </label>
            <input
              type="number"
              value={freeKm}
              onChange={(e) => setFreeKm(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Peak Hour Multiplier
            </label>
            <input
              type="number"
              step="0.1"
              min="1"
              max="5"
              value={peakMultiplier}
              onChange={(e) => setPeakMultiplier(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Peak Hour Flat Charge (₹)
            </label>
            <input
              type="number"
              value={peakHourChargeInr}
              onChange={(e) => setPeakHourChargeInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Card Title (App &amp; Web)
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="6 KL Water Tanker (6,000 L)"
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Short Subtitle</label>
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ideal for homes & villas"
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Highlight Badge
            </label>
            <input
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="MOST BOOKED / BESTSELLER"
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <ImageUploadField
              label="Tanker Card Image (Upload from computer or paste URL)"
              value={imageUrl}
              onChange={setImageUrl}
              folder="pricing"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Card Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Verified water supply with measured volume, live GPS & Gate PIN."
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Peak Hours Label
            </label>
            <input
              value={peakHoursLabel}
              onChange={(e) => setPeakHoursLabel(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            {Number(capacityLiters) >= 6000 && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={supportsHalfTanker}
                  onChange={(e) => setSupportsHalfTanker(e.target.checked)}
                  className="accent-[#064E3B]"
                />
                Enable Half / Full Tanker Variant
              </label>
            )}
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isPeakHoursActive}
                onChange={(e) => setIsPeakHoursActive(e.target.checked)}
                className="accent-[#064E3B]"
              />
              Apply Peak Hour Flat Charge Now
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="submit"
            disabled={saveRuleMutation.isPending || !activeCityId}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#053E2F] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saveRuleMutation.isPending
              ? 'Saving...'
              : editingRuleId
                ? 'Update Tanker Pricing & Details'
                : 'Save New Tanker Pricing Rule'}
          </button>
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6E2] bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </form>

      <DataTable
        columns={columns}
        data={rules}
        searchPlaceholder="Search tanker rules..."
        recordLabel="records"
      />
    </div>
  );
}
