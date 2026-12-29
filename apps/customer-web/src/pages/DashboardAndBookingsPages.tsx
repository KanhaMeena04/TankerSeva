import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  CalendarClock,
  CalendarPlus,
  Clock,
  CreditCard,
  Droplets,
  Headphones,
  IndianRupee,
  MapPin,
  Navigation,
  ShieldCheck,
  Star,
  Truck,
  Wallet,
  Zap,
} from 'lucide-react';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

function StatusBadge({ status }: { status: string }) {
  const color =
    status === 'COMPLETED' || status === 'DELIVERED'
      ? 'bg-emerald-100 text-emerald-800'
      : status === 'CANCELLED'
        ? 'bg-red-100 text-red-700'
        : status === 'IN_TRANSIT' || status === 'TRIP_STARTED' || status === 'ARRIVED'
          ? 'bg-[#E5D2A4] text-[#0F2752]'
          : 'bg-amber-100 text-amber-800';
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const { data: bookingsRes, isLoading } = useQuery({
    queryKey: ['my-bookings', 1],
    queryFn: () => api.bookings.listMine({ page: 1, limit: 5 }),
    enabled: Boolean(user),
  });

  const { data: couponsRes } = useQuery({
    queryKey: ['active-coupons'],
    queryFn: () => api.pricing.calculateQuote as unknown as never,
    enabled: false,
  });
  void couponsRes;

  const bookings = bookingsRes?.data.items ?? [];
  const initials = (user?.name || 'C')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Top Hero Banner matching Screenshot 1 */}
      <div className="relative overflow-hidden rounded-3xl border border-[#E5D2A4] bg-white shadow-sm">
        <img
          src="/tttt.png"
          alt="TankerSeva Water Delivery"
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover object-right sm:w-[68%]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F4F8FB] via-[#F4F8FB]/95 to-transparent sm:via-[#F4F8FB]/85" />

        <div className="relative z-10 flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-11">
          <div className="flex items-center gap-4 sm:gap-5">
            <div className="relative shrink-0">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white bg-[#064E3B] text-xl font-extrabold text-white shadow-md sm:h-20 sm:w-20 sm:text-2xl">
                {initials || 'C'}
              </div>
              <span className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full border-2 border-white bg-emerald-500" />
            </div>

            <div className="max-w-lg">
              <p className="text-sm font-semibold text-slate-600">Welcome Back,</p>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#0F2752] sm:text-3xl">
                {user?.name ?? 'Customer'} <span aria-hidden="true">👋</span>
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
                Manage your water tanker deliveries, payments, and saved addresses — all in one place.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5-Item Horizontal Action Strip */}
      <div className="relative z-20 -mt-10 mx-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-md sm:mx-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Link
            to="/bookings"
            className="flex items-center gap-3.5 rounded-xl bg-emerald-50/90 px-4 py-3.5 transition hover:bg-emerald-100/80"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600">Total Bookings</div>
              <div className="text-xl font-extrabold text-[#0F2752]">{bookings.length}</div>
            </div>
          </Link>

          <Link
            to="/payments"
            className="flex items-center gap-3.5 rounded-xl bg-sky-50/90 px-4 py-3.5 transition hover:bg-sky-100/80"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600">Payments &amp; Receipts</div>
              <div className="mt-0.5 text-xs font-bold text-[#064E3B]">View History →</div>
            </div>
          </Link>

          <Link
            to="/profile"
            className="flex items-center gap-3.5 rounded-xl bg-amber-50/90 px-4 py-3.5 transition hover:bg-amber-100/80"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700 shadow-sm">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600">Saved Addresses</div>
              <div className="mt-0.5 text-xs font-bold text-[#064E3B]">Manage Locations →</div>
            </div>
          </Link>

          <Link
            to="/contact"
            className="flex items-center gap-3.5 rounded-xl bg-indigo-50/90 px-4 py-3.5 transition hover:bg-indigo-100/80"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-700 shadow-sm">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600">Help &amp; Support</div>
              <div className="mt-0.5 text-xs font-bold text-[#064E3B]">Open Tickets →</div>
            </div>
          </Link>

          <Link
            to="/book"
            className="flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#04392B]"
          >
            <Droplets className="h-4 w-4" />
            <span>Book New Tanker →</span>
          </Link>
        </div>
      </div>

      {/* Main 2-Column Content Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Recent Bookings */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-5 w-5 text-[#064E3B]" />
              <h2 className="text-base font-extrabold text-[#0F2752]">Recent Bookings</h2>
            </div>
            <Link to="/bookings" className="text-xs font-bold text-[#064E3B] hover:underline">
              View All →
            </Link>
          </div>

          {isLoading ? (
            <div className="p-10 text-center text-sm text-slate-400">Loading bookings...</div>
          ) : bookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 shadow-inner">
                <Truck className="h-10 w-10" />
              </div>
              <h3 className="mt-4 text-lg font-extrabold text-[#0F2752]">No bookings yet!</h3>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
                Book your first water tanker now and get reliable water delivery at your convenience.
              </p>
              <Link
                to="/book"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#064E3B] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#04392B]"
              >
                <Droplets className="h-4 w-4" />
                <span>Book Water Tanker Now →</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {bookings.map((b) => (
                <Link
                  key={b.id}
                  to={`/bookings/${b.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 transition hover:bg-slate-50"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-[#0F2752]">{b.bookingCode}</span>
                      <StatusBadge status={b.status} />
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {b.bookingType} · {b.waterCategory} · {b.deliveryAddress.houseOrFlat}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-[#0F2752]">
                      {formatCurrencyMinor(b.totalAmountMinor)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {new Date(b.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Right: Quick Actions + Why Book with TankerSeva? */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-[#064E3B]" />
              <h2 className="text-base font-extrabold text-[#0F2752]">Quick Actions</h2>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <Link
                to="/book?type=INSTANT"
                className="flex flex-col items-center justify-center rounded-xl bg-emerald-50/90 px-3 py-4 text-center transition hover:bg-emerald-100/80"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                  <CalendarPlus className="h-5 w-5" />
                </div>
                <span className="mt-2.5 text-xs font-bold leading-snug text-[#0F2752]">
                  Book Instant Tanker
                </span>
              </Link>

              <Link
                to="/book?type=SCHEDULED"
                className="flex flex-col items-center justify-center rounded-xl bg-amber-50/90 px-3 py-4 text-center transition hover:bg-amber-100/80"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-amber-700 shadow-sm">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <span className="mt-2.5 text-xs font-bold leading-snug text-[#0F2752]">
                  Schedule Delivery
                </span>
              </Link>

              <Link
                to="/profile"
                className="flex flex-col items-center justify-center rounded-xl bg-sky-50/90 px-3 py-4 text-center transition hover:bg-sky-100/80"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-sky-700 shadow-sm">
                  <MapPin className="h-5 w-5" />
                </div>
                <span className="mt-2.5 text-xs font-bold leading-snug text-[#0F2752]">
                  Manage Addresses
                </span>
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-gradient-to-b from-white to-emerald-50/90 p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#064E3B]" />
              <h2 className="text-base font-extrabold text-[#0F2752]">Why Book with TankerSeva?</h2>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="flex items-center gap-2 rounded-xl bg-white/80 px-2.5 py-2.5 shadow-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <Clock className="h-4 w-4" />
                </div>
                <span className="text-[11px] font-bold leading-tight text-[#0F2752]">
                  On-Time Delivery
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-white/80 px-2.5 py-2.5 shadow-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-[11px] font-bold leading-tight text-[#0F2752]">
                  Verified Suppliers
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-white/80 px-2.5 py-2.5 shadow-sm">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <IndianRupee className="h-4 w-4" />
                </div>
                <span className="text-[11px] font-bold leading-tight text-[#0F2752]">
                  Secure Payments
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MyBookingsPage() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['my-bookings-list', statusFilter],
    queryFn: () => api.bookings.listMine({ page: 1, limit: 30, status: statusFilter || undefined }),
    enabled: Boolean(user),
  });

  const items = data?.data.items ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-[#0F2752]">My Bookings</h1>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="PAYMENT_PENDING">Payment Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="IN_TRANSIT">In Transit</option>
          <option value="DELIVERED">Delivered</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {isLoading ? (
        <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-400">Loading...</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No bookings found.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((b) => (
            <div key={b.id} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-bold text-[#0F2752]">{b.bookingCode}</span>
                  <StatusBadge status={b.status} />
                  <span className="text-xs rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                    {b.bookingType}
                  </span>
                </div>
                <p className="text-xs text-slate-600 flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {b.deliveryAddress.houseOrFlat} {b.deliveryAddress.landmark ? `· ${b.deliveryAddress.landmark}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-sm font-bold text-[#0F2752]">{formatCurrencyMinor(b.totalAmountMinor)}</div>
                  <div className="text-xs text-slate-500">{b.items.length} Tanker(s)</div>
                </div>
                <Link
                  to={`/bookings/${b.id}`}
                  className="rounded-lg border border-brand-primary px-3 py-1.5 text-xs font-semibold text-brand-primary hover:bg-[#E5D2A4]/60"
                >
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function BookingDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [cancelReason, setCancelReason] = useState('');
  const [ratingByItem, setRatingByItem] = useState<Record<string, number>>({});
  const [commentByItem, setCommentByItem] = useState<Record<string, string>>({});
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['booking-detail', id],
    queryFn: () => api.bookings.getById(id!),
    enabled: Boolean(id),
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.bookings.cancel(id!, { reason: cancelReason || 'Customer cancelled' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['booking-detail', id] });
    },
  });

  const runGatewayCheckout = async (orderData: {
    transaction: { id: string };
    gatewayOrder: {
      provider: string;
      paymentSessionId?: string;
      cashfreeEnv?: 'sandbox' | 'production';
    };
  }) => {
    const { transaction, gatewayOrder } = orderData;
    if (gatewayOrder.provider === 'CASHFREE' && gatewayOrder.paymentSessionId) {
      await new Promise<void>((resolve, reject) => {
        const win = window as unknown as {
          Cashfree?: (opts: { mode: string }) => {
            checkout: (opts: { paymentSessionId: string; redirectTarget: string }) => Promise<{ error?: { message?: string } }>;
          };
        };
        const launch = async () => {
          try {
            const cf = win.Cashfree?.({ mode: gatewayOrder.cashfreeEnv || 'production' });
            if (!cf) {
              reject(new Error('Cashfree SDK unavailable'));
              return;
            }
            const res = await cf.checkout({
              paymentSessionId: gatewayOrder.paymentSessionId!,
              redirectTarget: '_modal',
            });
            if (res?.error) {
              reject(new Error(res.error.message || 'Cashfree payment cancelled'));
              return;
            }
            resolve();
          } catch (e) {
            reject(e);
          }
        };
        if (win.Cashfree) {
          void launch();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
        script.onload = () => void launch();
        script.onerror = () => reject(new Error('Failed to load Cashfree SDK'));
        document.body.appendChild(script);
      });
      await api.payments.verifyCashfree(transaction.id);
      return;
    }
    throw new Error('Cashfree payment session could not be created. Please check Cashfree gateway settings.');
  };

  const payAdvanceMutation = useMutation({
    mutationFn: async () => {
      const orderRes = await api.payments.createOrder(
        { bookingId: id!, purpose: 'ADVANCE' },
        `adv-${id}-${Date.now()}`
      );
      await runGatewayCheckout(orderRes.data);
      return orderRes.data;
    },
    onSuccess: () => {
      setFeedbackMsg(
        'Advance payment verified! Booking confirmed and dispatched to eligible nearby suppliers.'
      );
      void queryClient.invalidateQueries({ queryKey: ['booking-detail', id] });
    },
    onError: (err) => setFeedbackMsg((err as Error).message),
  });

  const payBalanceMutation = useMutation({
    mutationFn: async (bookingItemId: string) => {
      const orderRes = await api.payments.createOrder(
        { bookingId: id!, bookingItemId, purpose: 'BALANCE' },
        `bal-${bookingItemId}-${Date.now()}`
      );
      await runGatewayCheckout(orderRes.data);
      return orderRes.data;
    },
    onSuccess: (res) => {
      setFeedbackMsg(`Remaining balance paid (${res.gatewayOrder.orderId}). You can now verify delivery OTP.`);
      void queryClient.invalidateQueries({ queryKey: ['booking-detail', id] });
    },
    onError: (err) => setFeedbackMsg((err as Error).message),
  });

  const reviewMutation = useMutation({
    mutationFn: (itemId: string) =>
      api.bookings.submitReview({
        bookingId: id!,
        bookingItemId: itemId,
        rating: ratingByItem[itemId] ?? 5,
        comment: commentByItem[itemId],
      }),
    onSuccess: () => {
      setFeedbackMsg('Thank you for your feedback!');
    },
  });

  if (isLoading) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-slate-400">Loading booking...</div>;
  }

  const booking = data?.data;
  if (!booking) {
    return <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-red-600">Booking not found.</div>;
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold font-mono text-[#0F2752]">{booking.bookingCode}</h1>
            <StatusBadge status={booking.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {booking.bookingType} · {booking.waterCategory} · Created {new Date(booking.createdAt).toLocaleString()}
          </p>
        </div>

        <Link
          to={`/tracking/${booking.id}`}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-secondary px-4 py-2 text-xs font-semibold text-white hover:bg-[#b97a54]"
        >
          <Navigation className="h-4 w-4" />
          <span>Live GPS Tracking</span>
        </Link>
      </div>

      {feedbackMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedbackMsg}
        </div>
      )}

      {booking.status === 'PAYMENT_PENDING' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-amber-900">
              Advance Payment Required ({formatCurrencyMinor(booking.advanceAmountMinor)})
            </div>
            <p className="text-xs text-amber-800 mt-0.5">
              Complete advance payment to confirm your booking and send live requests to verified suppliers.
            </p>
          </div>
          <button
            type="button"
            disabled={payAdvanceMutation.isPending}
            onClick={() => payAdvanceMutation.mutate()}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-primary px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#024738] disabled:opacity-50"
          >
            <CreditCard className="h-4 w-4" />
            <span>
              {payAdvanceMutation.isPending
                ? 'Verifying Payment...'
                : `Pay Advance (${formatCurrencyMinor(booking.advanceAmountMinor)})`}
            </span>
          </button>
        </div>
      )}

      {/* Tanker Items */}
      <div className="space-y-4">
        {booking.items.map((item) => (
          <div key={item.id} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Truck className="h-5 w-5 text-brand-primary" />
                <div>
                  <div className="font-bold text-[#0F2752]">
                    Water Tanker ({item.variant === 'HALF' ? 'Half Load' : 'Full Tanker'}) —{' '}
                    {item.capacityLiters.toLocaleString('en-IN')} L
                  </div>
                  <div className="text-xs text-slate-500">Item Status: {item.status.replace(/_/g, ' ')}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-bold text-[#0F2752]">{formatCurrencyMinor(item.pricing.totalMinor)}</div>
                <div className="text-xs text-slate-500">
                  Balance: {formatCurrencyMinor(item.pricing.remainingAmountMinor)} ({item.remainingPaymentStatus})
                </div>
              </div>
            </div>

            {item.deliveryOtp && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-900">
                  Delivery Verification OTP (share only upon water delivery):
                </span>
                <span className="font-mono text-lg font-extrabold tracking-widest text-amber-900">
                  {item.deliveryOtp}
                </span>
              </div>
            )}

            {item.supplierDetailsVisible && item.supplierSnapshot ? (
              <div className="rounded-xl bg-[#F6E9C8] p-4 text-xs space-y-1">
                <div className="font-semibold text-[#0F2752]">
                  Assigned Supplier: {item.supplierSnapshot.businessName}
                </div>
                <div className="text-slate-600">
                  Vehicle: <span className="font-mono font-semibold">{item.supplierSnapshot.vehicleNumber}</span> · Contact:{' '}
                  {item.supplierSnapshot.mobile}
                </div>
                {item.supplierSnapshot.driverName && (
                  <div className="text-slate-600">
                    Driver: {item.supplierSnapshot.driverName} ({item.supplierSnapshot.driverMobile})
                  </div>
                )}
              </div>
            ) : booking.bookingType === 'SCHEDULED' && item.supplierVisibleToCustomerAt ? (
              <div className="rounded-xl bg-[#E5D2A4]/60 px-4 py-3 text-xs text-[#0F2752] flex items-center gap-2">
                <Clock className="h-4 w-4" />
                <span>
                  Supplier & vehicle details become visible 2 hours before your slot (
                  {new Date(item.supplierVisibleToCustomerAt).toLocaleString()}).
                </span>
              </div>
            ) : null}

            {item.remainingPaymentStatus === 'PENDING' && item.status !== 'CANCELLED' && (
              <button
                type="button"
                onClick={() => payBalanceMutation.mutate(item.id)}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <CreditCard className="h-3.5 w-3.5" />
                <span>Pay Remaining Balance Online ({formatCurrencyMinor(item.pricing.remainingAmountMinor)})</span>
              </button>
            )}

            {(item.status === 'DELIVERED' || item.status === 'COMPLETED') && (
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Star className="h-3.5 w-3.5 text-amber-500" />
                  <span>Rate This Delivery</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={ratingByItem[item.id] ?? 5}
                    onChange={(e) =>
                      setRatingByItem((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>{r} Stars</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Share delivery feedback..."
                    value={commentByItem[item.id] ?? ''}
                    onChange={(e) =>
                      setCommentByItem((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => reviewMutation.mutate(item.id)}
                    className="rounded-lg bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Submit Review
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-5 flex flex-wrap items-center gap-3">
          <AlertCircle className="h-4 w-4 text-red-500" />
          <input
            type="text"
            placeholder="Cancellation reason..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => cancelMutation.mutate()}
            disabled={cancelMutation.isPending}
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            Cancel Booking
          </button>
        </div>
      )}
    </div>
  );
}
