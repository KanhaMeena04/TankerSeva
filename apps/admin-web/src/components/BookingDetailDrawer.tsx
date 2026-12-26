import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  IndianRupee,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Search,
  Send,
  Truck,
  User,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { formatCurrencyMinor, type BookingDTO } from '@tankerseva/shared-types';
import { StatusPill, type PillTone } from './AdminUi';
import { adminApi, adminHttpClient } from '../services/api';

interface BookingDetailResponse {
  booking: {
    id: string;
    bookingCode: string;
    bookingType: string;
    waterCategory: string;
    status: string;
    scheduledDate?: string;
    scheduledSlotLabel?: string;
    cityName?: string;
    cityCode?: string;
    stateName?: string;
    zoneName?: string;
    totalAmountMinor: number;
    advanceAmountMinor: number;
    remainingAmountMinor: number;
    advancePaidMinor: number;
    remainingPaidMinor: number;
    couponCode?: string;
    discountMinor?: number;
    notes?: string;
    cancellationReason?: string;
    cancelledAt?: string;
    createdAt?: string;
    deliveryAddress?: {
      label?: string;
      houseOrFlat?: string;
      societyOrBuilding?: string;
      street?: string;
      landmark?: string;
      localityName?: string;
      pincode?: string;
      contactName?: string;
      contactMobile?: string;
      deliveryInstructions?: string;
      parkingRestrictions?: string;
      location?: { coordinates?: [number, number] };
    };
    items: {
      id: string;
      capacityLiters: number;
      variant: string;
      waterCategory: string;
      status: string;
      deliveryOtp?: string;
      remainingPaymentStatus: string;
      remainingCollectionMethod?: string;
      commissionMinor?: number;
      supplierNetEarningMinor?: number;
      tripStartedAt?: string;
      deliveredAt?: string;
      completedAt?: string;
      pricing: {
        basePriceMinor: number;
        deliveryChargeMinor?: number;
        distanceChargeMinor: number;
        peakSurchargeMinor: number;
        platformFeeMinor: number;
        otherChargesMinor: number;
        discountMinor: number;
        taxMinor: number;
        totalMinor: number;
        advancePercent: number;
        advanceAmountMinor: number;
        remainingAmountMinor: number;
      };
      supplierSnapshot?: {
        businessName: string;
        ownerName: string;
        mobile: string;
        vehicleNumber: string;
        driverName?: string;
        driverMobile?: string;
      };
    }[];
  };
  customer: {
    id: string;
    name: string;
    mobile: string;
    email?: string;
  } | null;
  statusLogs: {
    id: string;
    fromStatus?: string;
    toStatus: string;
    actorRole: string;
    reason?: string;
    createdAt: string;
  }[];
  bids: {
    id: string;
    supplierId: string;
    businessName: string;
    ownerName: string;
    mobile: string;
    reliabilityScore: number;
    availability: string;
    proposedRateMinor: number;
    tankerCount: number;
    tankerAvailability?: string;
    deliveryCommitment?: string;
    notes?: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    createdAt: string;
  }[];
  suppliersList: {
    id: string;
    businessName: string;
    ownerName: string;
    mobile: string;
    cityId: string;
    isSameCity: boolean;
    reliabilityScore: number;
    availability: string;
  }[];
}

type DrawerTab = 'overview' | 'bids' | 'items' | 'timeline';

function statusTone(status: string): PillTone {
  const s = (status || '').toUpperCase();
  if (['COMPLETED', 'CONFIRMED', 'APPROVED', 'PAID'].includes(s)) return 'green';
  if (['ASSIGNED', 'SUPPLIER_ASSIGNED', 'DRIVER_ASSIGNED', 'ALLOCATING', 'IN_TRANSIT', 'TRIP_STARTED', 'ARRIVED'].includes(s))
    return 'blue';
  if (s.includes('PENDING') || s === 'ESCALATED') return 'amber';
  if (['CANCELLED', 'REJECTED'].includes(s)) return 'rose';
  return 'slate';
}

function fmtDateTime(val?: string) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function BookingDetailDrawer({
  bookingId,
  initialBooking,
  onClose,
}: {
  bookingId: string | null;
  initialBooking?: BookingDTO | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [supplierSearch, setSupplierSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-booking-detail', bookingId],
    queryFn: async () =>
      (await adminHttpClient.get<BookingDetailResponse>(`/admin/bookings/${bookingId}`)).data,
    enabled: Boolean(bookingId),
    retry: 0,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const approveBidMutation = useMutation({
    mutationFn: (bidId: string) =>
      adminHttpClient.post(`/admin/bookings/${bookingId}/bids/${bidId}/approve`, {}),
    onSuccess: (res) => {
      const msg = (res as unknown as { message?: string })?.message || 'Bid approved & supplier assigned!';
      showToast(msg);
      void queryClient.invalidateQueries({ queryKey: ['admin-booking-detail', bookingId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    },
  });

  const assignSupplierMutation = useMutation({
    mutationFn: (supplierId: string) =>
      adminHttpClient.post(`/admin/bookings/${bookingId}/assign-supplier`, { supplierId }),
    onSuccess: (res) => {
      const msg = (res as unknown as { message?: string })?.message || 'Supplier assigned!';
      showToast(msg);
      void queryClient.invalidateQueries({ queryKey: ['admin-booking-detail', bookingId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    },
  });

  const autoAllocateMutation = useMutation({
    mutationFn: (bookingItemId: string) => adminApi.admin.autoAllocate(bookingItemId),
    onSuccess: () => {
      showToast('Auto-dispatch triggered!');
      void queryClient.invalidateQueries({ queryKey: ['admin-booking-detail', bookingId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
    },
  });

  const sendInvoiceMutation = useMutation({
    mutationFn: () => adminHttpClient.post(`/admin/bookings/${bookingId}/send-invoice`, {}),
    onSuccess: (res) => {
      const msg = (res as unknown as { message?: string })?.message || 'Invoice sent to customer!';
      showToast(msg);
    },
    onError: () => {
      showToast('Backend /send-invoice not reachable — use Download Invoice to save/share PDF.');
    },
  });

  if (!bookingId) return null;

  const fallbackBooking: BookingDetailResponse['booking'] | undefined = initialBooking
    ? {
        id: initialBooking.id,
        bookingCode: initialBooking.bookingCode,
        bookingType: initialBooking.bookingType,
        waterCategory: initialBooking.waterCategory,
        status: initialBooking.status,
        scheduledDate: initialBooking.scheduledDate,
        scheduledSlotLabel: initialBooking.scheduledSlotLabel,
        totalAmountMinor: initialBooking.totalAmountMinor,
        advanceAmountMinor: initialBooking.advanceAmountMinor,
        remainingAmountMinor: initialBooking.remainingAmountMinor,
        advancePaidMinor: initialBooking.advancePaidMinor,
        remainingPaidMinor: initialBooking.remainingPaidMinor,
        createdAt: initialBooking.createdAt,
        deliveryAddress: initialBooking.deliveryAddress,
        items: (initialBooking.items ?? []).map((it) => ({
          id: it.id,
          capacityLiters: it.capacityLiters,
          variant: it.variant ?? 'FULL',
          waterCategory: it.waterCategory,
          status: it.status,
          deliveryOtp: it.deliveryOtp,
          remainingPaymentStatus: it.remainingPaymentStatus,
          remainingCollectionMethod: it.remainingCollectionMethod,
          pricing: it.pricing,
          supplierSnapshot: it.supplierSnapshot,
        })),
      }
    : undefined;

  const b = data?.booking ?? fallbackBooking;
  const customer = data?.customer;
  const bids = data?.bids ?? [];
  const suppliers = data?.suppliersList ?? [];
  const statusLogs = data?.statusLogs ?? [];

  const handleDownloadInvoice = () => {
    if (!b) return;
    const w = window.open('', '_blank', 'width=850,height=720');
    if (!w) return;
    const addr = b.deliveryAddress;
    const fullAddr = [
      addr?.houseOrFlat,
      addr?.societyOrBuilding,
      addr?.street,
      addr?.landmark,
      addr?.localityName,
      b.cityName,
      addr?.pincode,
    ]
      .filter(Boolean)
      .join(', ');

    const rowsHtml = b.items
      .map(
        (it) => `<tr>
          <td>${it.capacityLiters.toLocaleString('en-IN')} L (${it.variant}) - ${it.waterCategory}</td>
          <td>${it.supplierSnapshot?.businessName || 'Pending Assignment'}</td>
          <td>${formatCurrencyMinor(it.pricing.basePriceMinor)}</td>
          <td>${formatCurrencyMinor((it.pricing.deliveryChargeMinor ?? 0) + it.pricing.distanceChargeMinor + it.pricing.peakSurchargeMinor)}</td>
          <td>${formatCurrencyMinor(it.pricing.taxMinor)}</td>
          <td><b>${formatCurrencyMinor(it.pricing.totalMinor)}</b></td>
        </tr>`
      )
      .join('');

    w.document.write(`<!doctype html><html><head><title>Invoice INV-${b.bookingCode}</title><style>
      body{font-family:system-ui,-apple-system,sans-serif;padding:36px;color:#0F172A;max-width:820px;margin:auto;line-height:1.5}
      header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #064E3B;padding-bottom:16px;margin-bottom:24px}
      h1{margin:0;color:#064E3B;font-size:24px;letter-spacing:-0.5px}
      .meta{font-size:12px;color:#475569;text-align:right}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;font-size:13px}
      .box{background:#F4F8F6;border:1px solid #DCE6E2;border-radius:10px;padding:12px}
      table{width:100%;border-collapse:collapse;margin-top:16px;font-size:12.5px}
      th,td{border:1px solid #CBD8D2;padding:9px;text-align:left}
      th{background:#E8F6EE;color:#0F2A1F}
      .totals{margin-top:20px;margin-left:auto;width:300px;font-size:13px}
      .totals div{display:flex;justify-content:space-between;padding:4px 0}
      .grand{border-top:2px solid #064E3B;margin-top:6px;padding-top:8px;font-size:16px;font-weight:800;color:#064E3B}
    </style></head><body>
      <header>
        <div><h1>TANKERSEVA</h1><div style="font-size:12px;color:#64748B">Pani On Demand • Tax Invoice</div></div>
        <div class="meta">
          <div><b>Invoice #:</b> INV-${b.bookingCode}</div>
          <div><b>Booking Code:</b> ${b.bookingCode}</div>
          <div><b>Date:</b> ${fmtDateTime(b.createdAt)}</div>
          <div><b>Status:</b> ${b.status}</div>
        </div>
      </header>
      <div class="grid">
        <div class="box">
          <div style="font-weight:700;color:#064E3B;margin-bottom:4px">Billed To</div>
          <div><b>${customer?.name || addr?.contactName || 'Customer'}</b></div>
          <div>${customer?.mobile || addr?.contactMobile || ''}</div>
          <div>${customer?.email || ''}</div>
        </div>
        <div class="box">
          <div style="font-weight:700;color:#064E3B;margin-bottom:4px">Delivery Address</div>
          <div>${fullAddr || '—'}</div>
          ${b.scheduledDate ? `<div style="margin-top:4px"><b>Schedule:</b> ${b.scheduledDate} (${b.scheduledSlotLabel || ''})</div>` : ''}
        </div>
      </div>
      <table>
        <thead><tr><th>Tanker & Water</th><th>Supplier</th><th>Base</th><th>Delivery/Peak</th><th>Tax</th><th>Total</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="totals">
        <div><span>Total Amount</span><b>${formatCurrencyMinor(b.totalAmountMinor)}</b></div>
        ${b.discountMinor ? `<div><span>Discount ${b.couponCode ? `(${b.couponCode})` : ''}</span><span>-${formatCurrencyMinor(b.discountMinor)}</span></div>` : ''}
        <div><span>Advance Paid</span><span>${formatCurrencyMinor(b.advancePaidMinor)}</span></div>
        <div class="grand"><span>Balance Remaining</span><span>${formatCurrencyMinor(b.remainingAmountMinor)}</span></div>
      </div>
      <p style="margin-top:36px;font-size:11px;color:#64748B">System-generated Tax Invoice from TankerSeva Admin Portal.</p>
      <script>window.print();</script>
    </body></html>`);
    w.document.close();
  };

  // Aggregate pricing across items
  const pricingAgg = (b?.items ?? []).reduce(
    (acc, it) => ({
      base: acc.base + (it.pricing?.basePriceMinor ?? 0),
      delivery: acc.delivery + (it.pricing?.deliveryChargeMinor ?? 0),
      distance: acc.distance + (it.pricing?.distanceChargeMinor ?? 0),
      peak: acc.peak + (it.pricing?.peakSurchargeMinor ?? 0),
      platform: acc.platform + (it.pricing?.platformFeeMinor ?? 0),
      other: acc.other + (it.pricing?.otherChargesMinor ?? 0),
      discount: acc.discount + (it.pricing?.discountMinor ?? 0),
      tax: acc.tax + (it.pricing?.taxMinor ?? 0),
    }),
    { base: 0, delivery: 0, distance: 0, peak: 0, platform: 0, other: 0, discount: 0, tax: 0 }
  );

  const q = supplierSearch.trim().toLowerCase();
  const filteredSuppliers = suppliers.filter((s) =>
    !q ? true : `${s.businessName} ${s.ownerName} ${s.mobile}`.toLowerCase().includes(q)
  );

  const addr = b?.deliveryAddress;
  const coords = addr?.location?.coordinates;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#02261C]/50 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-4xl flex-col bg-[#F4F8F6] shadow-2xl">
        {/* Drawer Header */}
        <div className="shrink-0 bg-[#02261C] px-6 py-5 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-extrabold tracking-tight text-white">
                  {b?.bookingCode || 'Loading...'}
                </span>
                {b && (
                  <>
                    <StatusPill
                      label={b.status.replace(/_/g, ' ')}
                      tone={statusTone(b.status)}
                    />
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                      {b.bookingType === 'INSTANT' ? (
                        <Zap className="h-3 w-3" />
                      ) : (
                        <Calendar className="h-3 w-3" />
                      )}
                      {b.bookingType}
                    </span>
                  </>
                )}
              </div>
              {b && (
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-emerald-100/80">
                  <span>Created: {fmtDateTime(b.createdAt)}</span>
                  {b.cityName && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {b.cityName}
                      {b.zoneName ? ` (${b.zoneName})` : ''}
                    </span>
                  )}
                  {b.scheduledDate && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#34D399]">
                      <Clock className="h-3.5 w-3.5" /> {b.scheduledDate} ·{' '}
                      {b.scheduledSlotLabel || ''}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {b && (
                <>
                  <button
                    type="button"
                    disabled={sendInvoiceMutation.isPending}
                    onClick={() => sendInvoiceMutation.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#059669] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendInvoiceMutation.isPending ? 'Sending...' : 'Send Invoice'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadInvoice}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Invoice
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-white/10 p-2 text-emerald-100 transition hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#DCE6E2] bg-white px-5 py-2">
          {(
            [
              ['overview', 'Overview & Pricing', FileText],
              ['bids', `Bids (${bids.length}) & Assign Supplier`, Award],
              ['items', `Tankers & Items (${b?.items.length ?? 0})`, Truck],
              ['timeline', `Timeline (${statusLogs.length})`, Clock],
            ] as const
          ).map(([key, label, Icon]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-[#064E3B] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-[#F4F8F6] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {toast && (
            <div className="mb-4 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#065F46]">
              ✓ {toast}
            </div>
          )}

          {isLoading && !b ? (
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-12 text-center text-sm text-slate-400">
              Loading full booking details...
            </div>
          ) : !b ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-xs font-semibold text-rose-700">
              Could not load booking details.
            </div>
          ) : (
            <>
              {isError && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
                  Showing cached booking summary (price, status, address &amp; invoice). Restart
                  backend to load live supplier bids &amp; full supplier list.
                </div>
              )}
              {/* TAB 1: OVERVIEW & PRICING */}
              {tab === 'overview' && (
                <div className="space-y-4">
                  {/* Top Summary Cards */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#CBEED8] bg-[#EAFBF1] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">Total Amount</div>
                      <div className="mt-1 text-xl font-extrabold text-[#047857]">
                        {formatCurrencyMinor(b.totalAmountMinor)}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#CFE2FC] bg-[#EDF5FF] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">Advance Paid</div>
                      <div className="mt-1 text-xl font-extrabold text-[#1D4ED8]">
                        {formatCurrencyMinor(b.advancePaidMinor)}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#FBE6B4] bg-[#FFF9E8] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">Balance Due</div>
                      <div className="mt-1 text-xl font-extrabold text-[#B45309]">
                        {formatCurrencyMinor(b.remainingAmountMinor)}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#E0D4FC] bg-[#F4F0FF] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">Bids Received</div>
                      <div className="mt-1 text-xl font-extrabold text-[#6D28D9]">
                        {bids.length}
                      </div>
                    </div>
                  </div>

                  {/* Customer & Delivery Address */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2.5 rounded-2xl border border-[#E2EAE6] bg-white p-4 text-xs">
                      <h3 className="flex items-center gap-2 font-extrabold uppercase tracking-wide text-[#059669]">
                        <User className="h-4 w-4" /> Customer Details
                      </h3>
                      <Row label="Customer Name" value={customer?.name || addr?.contactName} />
                      <Row
                        label="Mobile"
                        value={
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3 text-slate-400" />
                            {customer?.mobile || addr?.contactMobile || '—'}
                          </span>
                        }
                      />
                      <Row
                        label="Email"
                        value={
                          customer?.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3 text-slate-400" />
                              {customer.email}
                            </span>
                          ) : (
                            '—'
                          )
                        }
                      />
                      <Row label="Water Category" value={b.waterCategory} />
                      <Row label="Booking Notes" value={b.notes} />
                      {b.cancellationReason && (
                        <div className="rounded-xl bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                          <strong>Cancelled:</strong> {b.cancellationReason}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 rounded-2xl border border-[#E2EAE6] bg-white p-4 text-xs">
                      <h3 className="flex items-center gap-2 font-extrabold uppercase tracking-wide text-[#059669]">
                        <MapPin className="h-4 w-4" /> Delivery Address
                      </h3>
                      <Row label="Address Label" value={addr?.label} />
                      <Row
                        label="Full Address"
                        value={[
                          addr?.houseOrFlat,
                          addr?.societyOrBuilding,
                          addr?.street,
                          addr?.landmark,
                          addr?.localityName,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      />
                      <Row
                        label="City / State / PIN"
                        value={[b.cityName, b.stateName, addr?.pincode].filter(Boolean).join(', ')}
                      />
                      {coords && coords.length === 2 && (
                        <Row
                          label="GPS Coordinates"
                          value={`${coords[1].toFixed(5)}, ${coords[0].toFixed(5)}`}
                          mono
                        />
                      )}
                      <Row label="Delivery Instructions" value={addr?.deliveryInstructions} />
                      <Row label="Parking Restrictions" value={addr?.parkingRestrictions} />
                    </div>
                  </div>

                  {/* Assigned Supplier & Pricing Breakdown */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2.5 rounded-2xl border border-[#E2EAE6] bg-white p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <h3 className="flex items-center gap-2 font-extrabold uppercase tracking-wide text-[#059669]">
                          <Building2 className="h-4 w-4" /> Assigned Supplier &amp; Fleet
                        </h3>
                        <button
                          type="button"
                          onClick={() => setTab('bids')}
                          className="rounded-lg bg-[#EAFBF1] px-2.5 py-1 text-[10px] font-bold text-[#064E3B] hover:bg-[#D7F5E5]"
                        >
                          Change / Assign
                        </button>
                      </div>

                      {b.items.map((it, idx) => (
                        <div
                          key={it.id}
                          className="space-y-1.5 rounded-xl border border-[#EEF3F0] bg-[#F8FBFA] p-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#0F172A]">
                              Tanker #{idx + 1}: {it.capacityLiters.toLocaleString('en-IN')} L (
                              {it.variant})
                            </span>
                            <StatusPill
                              label={it.status.replace(/_/g, ' ')}
                              tone={statusTone(it.status)}
                            />
                          </div>
                          {it.supplierSnapshot ? (
                            <>
                              <Row label="Supplier" value={it.supplierSnapshot.businessName} />
                              <Row label="Owner" value={it.supplierSnapshot.ownerName} />
                              <Row label="Supplier Mobile" value={it.supplierSnapshot.mobile} />
                              <Row
                                label="Vehicle No."
                                value={it.supplierSnapshot.vehicleNumber}
                                mono
                              />
                              <Row
                                label="Driver"
                                value={
                                  it.supplierSnapshot.driverName
                                    ? `${it.supplierSnapshot.driverName} (${it.supplierSnapshot.driverMobile || ''})`
                                    : 'Not assigned yet'
                                }
                              />
                              {it.deliveryOtp && (
                                <Row
                                  label="Gate PIN / OTP"
                                  value={
                                    <span className="inline-flex items-center gap-1 rounded bg-[#FEF3C7] px-2 py-0.5 font-mono font-bold text-[#B45309]">
                                      <KeyRound className="h-3 w-3" /> {it.deliveryOtp}
                                    </span>
                                  }
                                />
                              )}
                            </>
                          ) : (
                            <div className="py-2 text-center text-[11px] font-medium text-amber-700">
                              No supplier assigned yet. Open <strong>Bids &amp; Assign Supplier</strong>{' '}
                              tab to approve a bid or assign manually.
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2 rounded-2xl border border-[#E2EAE6] bg-white p-4 text-xs">
                      <h3 className="flex items-center gap-2 font-extrabold uppercase tracking-wide text-[#059669]">
                        <IndianRupee className="h-4 w-4" /> Complete Pricing Breakdown
                      </h3>
                      <Row label="Base Tanker Price" value={formatCurrencyMinor(pricingAgg.base)} />
                      <Row
                        label="Base Delivery Charge"
                        value={formatCurrencyMinor(pricingAgg.delivery)}
                      />
                      <Row
                        label="Extra Distance Charge"
                        value={formatCurrencyMinor(pricingAgg.distance)}
                      />
                      <Row label="Peak Hour Surcharge" value={formatCurrencyMinor(pricingAgg.peak)} />
                      <Row label="Platform Fee" value={formatCurrencyMinor(pricingAgg.platform)} />
                      {pricingAgg.other > 0 && (
                        <Row label="Other Charges" value={formatCurrencyMinor(pricingAgg.other)} />
                      )}
                      {(pricingAgg.discount > 0 || (b.discountMinor ?? 0) > 0) && (
                        <Row
                          label={`Discount ${b.couponCode ? `(${b.couponCode})` : ''}`}
                          value={`-${formatCurrencyMinor(b.discountMinor || pricingAgg.discount)}`}
                        />
                      )}
                      <Row label="Tax (GST)" value={formatCurrencyMinor(pricingAgg.tax)} />
                      <div className="my-1 border-t border-[#EEF3F0] pt-2">
                        <Row
                          label="Grand Total"
                          value={
                            <span className="text-sm font-extrabold text-[#064E3B]">
                              {formatCurrencyMinor(b.totalAmountMinor)}
                            </span>
                          }
                        />
                      </div>
                      <Row
                        label="Advance Paid"
                        value={formatCurrencyMinor(b.advancePaidMinor)}
                      />
                      <Row
                        label="Balance Remaining"
                        value={formatCurrencyMinor(b.remainingAmountMinor)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: SUPPLIER BIDS & MANUAL SUPPLIER ASSIGNMENT */}
              {tab === 'bids' && (
                <div className="space-y-5">
                  {/* Supplier Bids Section */}
                  <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
                          <Award className="h-4 w-4 text-[#059669]" />
                          Supplier Bids ({bids.length}) — Sorted Lowest Bid First
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Suppliers place bids from the Supplier App. Approve the best / lowest bid
                          to assign this booking.
                        </p>
                      </div>
                    </div>

                    {bids.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#DCE6E2] bg-[#F8FBFA] p-6 text-center text-xs text-slate-500">
                        No supplier bids placed yet for this booking. You can assign{' '}
                        <strong>any supplier directly</strong> from the Supplier List below.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {bids.map((bid, idx) => {
                          const isLowest = idx === 0;
                          return (
                            <div
                              key={bid.id}
                              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                                bid.status === 'APPROVED'
                                  ? 'border-[#86EFAC] bg-[#EAFBF1]'
                                  : isLowest
                                    ? 'border-[#CBEAD9] bg-[#F6FCF9]'
                                    : 'border-[#E2EAE6] bg-white'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-extrabold text-[#0F172A]">
                                    {bid.businessName}
                                  </span>
                                  {isLowest && (
                                    <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                                      Lowest Bid
                                    </span>
                                  )}
                                  <StatusPill
                                    label={bid.status}
                                    tone={statusTone(bid.status)}
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                  <span>{bid.ownerName}</span>
                                  <span>{bid.mobile}</span>
                                  <span>Reliability: {bid.reliabilityScore}%</span>
                                  {bid.deliveryCommitment && (
                                    <span>Commitment: {bid.deliveryCommitment}</span>
                                  )}
                                </div>
                                {bid.notes && (
                                  <div className="text-[11px] text-slate-600">
                                    Note: {bid.notes}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <div className="text-[10px] font-semibold uppercase text-slate-400">
                                    Bid Amount
                                  </div>
                                  <div className="text-lg font-extrabold text-[#064E3B]">
                                    {formatCurrencyMinor(bid.proposedRateMinor)}
                                  </div>
                                </div>

                                {bid.status !== 'APPROVED' && (
                                  <button
                                    type="button"
                                    disabled={approveBidMutation.isPending}
                                    onClick={() => approveBidMutation.mutate(bid.id)}
                                    className="inline-flex items-center gap-1 rounded-xl bg-[#064E3B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#053E2F] disabled:opacity-50"
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    Approve &amp; Assign
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Manual Supplier Assignment List (fallback when no bids or override) */}
                  <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
                          <UserCheck className="h-4 w-4 text-[#059669]" />
                          All Approved Suppliers ({filteredSuppliers.length})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Assign directly to any supplier (same-city suppliers shown first).
                        </p>
                      </div>
                      <div className="relative w-60 max-w-full">
                        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                        <input
                          type="text"
                          value={supplierSearch}
                          onChange={(e) => setSupplierSearch(e.target.value)}
                          placeholder="Search supplier name/mobile..."
                          className="w-full rounded-xl border border-[#DCE6E2] bg-[#F8FBFA] py-1.5 pl-8 pr-3 text-xs"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="min-w-full border-collapse text-left text-xs">
                        <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                          <tr>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">
                              Supplier
                            </th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">
                              Mobile
                            </th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">
                              Availability
                            </th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">
                              Reliability
                            </th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredSuppliers.map((sup) => (
                            <tr key={sup.id} className="hover:bg-[#F5FBF8]">
                              <td className="border border-[#CBD8D2] px-3.5 py-2.5">
                                <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                                  {sup.businessName}
                                  {sup.isSameCity && (
                                    <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[9.5px] font-bold text-[#15803D]">
                                      Same City
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400">{sup.ownerName}</div>
                              </td>
                              <td className="border border-[#CBD8D2] px-3.5 py-2.5 text-slate-700">
                                {sup.mobile}
                              </td>
                              <td className="border border-[#CBD8D2] px-3.5 py-2.5">
                                <StatusPill
                                  label={sup.availability}
                                  tone={sup.availability === 'ONLINE' ? 'green' : 'slate'}
                                />
                              </td>
                              <td className="border border-[#CBD8D2] px-3.5 py-2.5 font-bold text-[#059669]">
                                {sup.reliabilityScore}%
                              </td>
                              <td className="border border-[#CBD8D2] px-3.5 py-2.5">
                                <button
                                  type="button"
                                  disabled={assignSupplierMutation.isPending}
                                  onClick={() => assignSupplierMutation.mutate(sup.id)}
                                  className="rounded-lg bg-[#064E3B] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#053E2F] disabled:opacity-50"
                                >
                                  Assign Supplier
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ITEMS & DISPATCH */}
              {tab === 'items' && (
                <div className="space-y-3">
                  {b.items.map((it, idx) => (
                    <div
                      key={it.id}
                      className="rounded-2xl border border-[#E2EAE6] bg-white p-4 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-[#0F172A]">
                              Item #{idx + 1}: {it.capacityLiters.toLocaleString('en-IN')} L (
                              {it.variant})
                            </span>
                            <StatusPill
                              label={it.status.replace(/_/g, ' ')}
                              tone={statusTone(it.status)}
                            />
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            Water: {it.waterCategory} · Total:{' '}
                            <strong>{formatCurrencyMinor(it.pricing.totalMinor)}</strong> · Payment:{' '}
                            {it.remainingPaymentStatus}
                            {it.remainingCollectionMethod
                              ? ` (${it.remainingCollectionMethod})`
                              : ''}
                          </div>
                        </div>
                        {(it.status === 'CONFIRMED' || it.status === 'ESCALATED') && (
                          <button
                            type="button"
                            disabled={autoAllocateMutation.isPending}
                            onClick={() => autoAllocateMutation.mutate(it.id)}
                            className="rounded-xl bg-[#064E3B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
                          >
                            Auto-Dispatch
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAB 4: TIMELINE */}
              {tab === 'timeline' && (
                <div className="space-y-2.5 rounded-2xl border border-[#E2EAE6] bg-white p-5">
                  {statusLogs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      No status history recorded yet.
                    </div>
                  ) : (
                    statusLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#EEF3F0] bg-[#F8FBFA] p-3 text-xs"
                      >
                        <div className="flex items-start gap-2.5">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                          <div>
                            <div className="font-bold text-[#0F172A]">
                              {log.fromStatus ? `${log.fromStatus} → ` : ''}
                              {log.toStatus}
                            </div>
                            {log.reason && <div className="text-slate-600">{log.reason}</div>}
                            <div className="text-[10px] text-slate-400">By {log.actorRole}</div>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-500">
                          {fmtDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-[11px] font-medium text-slate-500">{label}</span>
      <span
        className={`text-right font-semibold text-[#0F172A] ${mono ? 'font-mono text-[11px]' : ''}`}
      >
        {value || '—'}
      </span>
    </div>
  );
}
