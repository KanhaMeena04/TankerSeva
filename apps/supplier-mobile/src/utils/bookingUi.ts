import type { BookingItemDTO, DriverDTO, TankerDTO } from '@tankerseva/shared-types';
import { COLORS } from '../theme/colors';

export type BookingBucket = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'REJECTED';
export type DateRangeKey = 'THIS_MONTH' | 'THIS_WEEK' | 'TODAY' | 'ALL_TIME';

export interface PopulatedBookingMeta {
  _id?: string;
  id?: string;
  bookingCode?: string;
  bookingType?: string;
  scheduledDate?: string;
  scheduledSlotLabel?: string;
  deliveryAddress?: {
    houseOrFlat?: string;
    societyOrBuilding?: string;
    street?: string;
    landmark?: string;
    localityName?: string;
    pincode?: string;
    contactName?: string;
    contactMobile?: string;
  };
  customerId?: string;
}

export interface SupplierBookingItemRecord extends BookingItemDTO {
  _id?: string;
  createdAt?: string;
  updatedAt?: string;
  tripStartedAt?: string;
  completedAt?: string;
  booking?: PopulatedBookingMeta;
}

export interface NormalizedBookingView {
  raw: SupplierBookingItemRecord;
  itemId: string;
  bookingCode: string;
  bucket: Exclude<BookingBucket, 'ALL'>;
  statusLabel: string;
  statusBadgeBg: string;
  statusBadgeText: string;
  statusDotColor: string;
  accentColor: string;
  customerName: string;
  customerMobile: string;
  deliveryAddressLine: string;
  dateTimeLabel: string;
  shortDateTimeLabel: string;
  dateObj: Date | null;
  waterCategoryLabel: string;
  capacityLabel: string;
  variantLabel: string;
  totalMinor: number;
  advanceMinor: number;
  remainingMinor: number;
  paymentStatusLabel: string;
  paymentPaid: boolean;
  tankerNumber: string;
  tankerCapacityText: string;
  tankerId?: string;
  driverName: string;
  driverMobile: string;
  driverId?: string;
  driverInitials: string;
  createdAt?: string;
  tripStartedAt?: string;
  deliveredAt?: string;
  completedAt?: string;
  isOnRoute: boolean;
  isActive: boolean;
}

export const DATE_RANGE_OPTIONS: Array<{ key: DateRangeKey; label: string }> = [
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'THIS_WEEK', label: 'This Week' },
  { key: 'TODAY', label: 'Today' },
  { key: 'ALL_TIME', label: 'All Time' },
];

export function formatInrCompact(minorAmount: number | undefined | null): string {
  const safeMinor = typeof minorAmount === 'number' && Number.isFinite(minorAmount) ? minorAmount : 0;
  const major = safeMinor / 100;
  const hasDecimals = Math.abs(major - Math.round(major)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(major);
}

export function formatDateTime(iso?: string, short = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    ...(short ? {} : { year: 'numeric' }),
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart.toUpperCase()}`;
}

export function getBookingBucket(status: string): Exclude<BookingBucket, 'ALL'> {
  if (status === 'DELIVERED' || status === 'COMPLETED') return 'COMPLETED';
  if (status === 'CANCELLED') return 'CANCELLED';
  if (status === 'ESCALATED') return 'REJECTED';
  return 'ACTIVE';
}

export function getStatusVisuals(status: string): {
  label: string;
  bg: string;
  text: string;
  dot: string;
  accent: string;
} {
  const bucket = getBookingBucket(status);
  if (bucket === 'COMPLETED') {
    return {
      label: 'Completed',
      bg: COLORS.background,
      text: COLORS.primary,
      dot: COLORS.primary,
      accent: COLORS.primary,
    };
  }
  if (bucket === 'CANCELLED') {
    return {
      label: 'Cancelled',
      bg: COLORS.background,
      text: COLORS.warning,
      dot: COLORS.warning,
      accent: COLORS.warning,
    };
  }
  if (bucket === 'REJECTED') {
    return {
      label: 'Rejected',
      bg: '#FEE2E2',
      text: COLORS.danger,
      dot: COLORS.danger,
      accent: COLORS.danger,
    };
  }

  let label = 'Active';
  if (status === 'DRIVER_ASSIGNED') label = 'Assigned';
  else if (status === 'TRIP_STARTED' || status === 'APPROACHING') label = 'On Route';
  else if (status === 'ARRIVED') label = 'Arrived';
  else if (status === 'SUPPLIER_ASSIGNED') label = 'Active';
  else if (status === 'ALLOCATING') label = 'Allocating';

  return {
    label,
    bg: COLORS.sand,
    text: COLORS.teal,
    dot: COLORS.teal,
    accent: COLORS.teal,
  };
}

export function formatWaterCategory(category?: string): string {
  if (!category) return 'Standard Water';
  return `${category
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())} Water`;
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DR';
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export function matchesDateRange(iso: string | undefined, range: DateRangeKey): boolean {
  if (range === 'ALL_TIME') return true;
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  if (range === 'TODAY') {
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }
  if (range === 'THIS_WEEK') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const day = start.getDay();
    const diff = day === 0 ? 6 : day - 1;
    start.setDate(start.getDate() - diff);
    return d >= start;
  }
  // THIS_MONTH
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function normalizeBookingItem(
  item: SupplierBookingItemRecord,
  tankers: TankerDTO[],
  drivers: DriverDTO[]
): NormalizedBookingView {
  const itemId = item.id || item._id || '';
  const bookingMeta = item.booking;
  const rawCode = bookingMeta?.bookingCode || (itemId ? `TS-${itemId.slice(-8).toUpperCase()}` : 'BOOKING');
  const bookingCode = rawCode.startsWith('#') ? rawCode : `#${rawCode}`;

  const bucket = getBookingBucket(item.status);
  const visuals = getStatusVisuals(item.status);

  const addr = bookingMeta?.deliveryAddress;
  const customerName = addr?.contactName || 'Customer';
  const customerMobile = addr?.contactMobile || '—';
  const deliveryParts = [
    addr?.houseOrFlat,
    addr?.societyOrBuilding,
    addr?.street,
    addr?.localityName,
    addr?.landmark ? `Near ${addr.landmark}` : undefined,
    addr?.pincode,
  ].filter(Boolean);
  const deliveryAddressLine = deliveryParts.length > 0 ? deliveryParts.join(', ') : 'Delivery address not provided';

  const tankerId = item.assignedTankerId ? String(item.assignedTankerId) : undefined;
  const matchedTanker = tankerId ? tankers.find((t) => t.id === tankerId) : undefined;
  const tankerNumber =
    item.supplierSnapshot?.vehicleNumber || matchedTanker?.vehicleNumber || 'Unassigned';
  const capLiters = matchedTanker?.capacityLiters ?? item.capacityLiters ?? 0;
  const tankerCapacityText = capLiters > 0 ? `${capLiters.toLocaleString('en-IN')} L` : '—';

  const driverId = item.assignedDriverId ? String(item.assignedDriverId) : undefined;
  const matchedDriver = driverId ? drivers.find((d) => d.id === driverId) : undefined;
  const driverName = item.supplierSnapshot?.driverName || matchedDriver?.name || 'Unassigned';
  const driverMobile = item.supplierSnapshot?.driverMobile || matchedDriver?.mobile || '';

  const timestampIso = bookingMeta?.scheduledDate || item.createdAt;
  const parsedDate = timestampIso ? new Date(timestampIso) : null;
  const dateObj = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

  const totalMinor = item.pricing?.totalMinor ?? 0;
  const advanceMinor = item.pricing?.advanceAmountMinor ?? 0;
  const remainingMinor = item.pricing?.remainingAmountMinor ?? 0;

  const paymentPaid =
    item.remainingPaymentStatus === 'PAID' ||
    bucket === 'COMPLETED' ||
    (remainingMinor === 0 && advanceMinor > 0);
  let paymentStatusLabel = 'Advance Paid';
  if (paymentPaid) {
    paymentStatusLabel =
      item.remainingCollectionMethod === 'DIRECT_CASH'
        ? 'Paid (Cash)'
        : item.remainingCollectionMethod === 'DIRECT_UPI'
          ? 'Paid (UPI)'
          : 'Paid (Online)';
  } else if (bucket === 'CANCELLED') {
    paymentStatusLabel = 'Cancelled';
  } else if (remainingMinor > 0 && advanceMinor > 0) {
    paymentStatusLabel = `Balance ${formatInrCompact(remainingMinor)}`;
  }

  const isOnRoute =
    item.status === 'TRIP_STARTED' || item.status === 'APPROACHING' || item.status === 'ARRIVED';

  return {
    raw: item,
    itemId,
    bookingCode,
    bucket,
    statusLabel: visuals.label,
    statusBadgeBg: visuals.bg,
    statusBadgeText: visuals.text,
    statusDotColor: visuals.dot,
    accentColor: visuals.accent,
    customerName,
    customerMobile,
    deliveryAddressLine,
    dateTimeLabel: formatDateTime(item.createdAt || bookingMeta?.scheduledDate, false),
    shortDateTimeLabel: formatDateTime(item.createdAt || bookingMeta?.scheduledDate, true),
    dateObj,
    waterCategoryLabel: formatWaterCategory(item.waterCategory),
    capacityLabel: `${(item.capacityLiters || 0).toLocaleString('en-IN')} Liters`,
    variantLabel: item.variant === 'HALF' ? 'Half Tanker' : 'Full Tanker',
    totalMinor,
    advanceMinor,
    remainingMinor,
    paymentStatusLabel,
    paymentPaid,
    tankerNumber,
    tankerCapacityText,
    tankerId,
    driverName,
    driverMobile,
    driverId,
    driverInitials: getInitials(driverName === 'Unassigned' ? 'DR' : driverName),
    createdAt: item.createdAt,
    tripStartedAt: item.tripStartedAt,
    deliveredAt: item.deliveredAt,
    completedAt: item.completedAt,
    isOnRoute,
    isActive: bucket === 'ACTIVE',
  };
}
