import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Droplet,
  ExternalLink,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  IndianRupee,
  Landmark,
  Mail,
  MapPin,
  Pause,
  Phone,
  ShieldCheck,
  Truck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { StatusPill, type PillTone } from './AdminUi';
import { API_BASE_URL, adminHttpClient } from '../services/api';

interface SupplierDetailResponse {
  supplier: {
    id: string;
    supplierType?: string;
    ownerName?: string;
    mobile?: string;
    email?: string;
    residentialAddress?: string;
    city?: string;
    state?: string;
    pincode?: string;
    businessName: string;
    businessType?: string;
    businessAddress?: string;
    cityName?: string;
    cityCode?: string;
    stateName?: string;
    zones?: { id: string; name: string; code: string; radiusKm?: number }[];
    serviceLocation?: { coordinates?: [number, number] };
    panNumber?: string;
    panMasked?: string;
    aadhaarNumber?: string;
    aadhaarMasked?: string;
    gstNumber?: string;
    ownerPhotoFileKey?: string;
    ownerPhotoUrl?: string;
    aadhaarPhotoFileKey?: string;
    aadhaarPhotoUrl?: string;
    panPhotoFileKey?: string;
    panPhotoUrl?: string;
    bankDetails?: {
      accountHolderName?: string;
      bankName?: string;
      accountNumber?: string;
      accountNumberMasked?: string;
      ifscCode?: string;
      upiId?: string;
    };
    verificationStatus: string;
    verificationNotes?: string;
    verifiedByName?: string;
    verifiedByEmail?: string;
    verifiedAt?: string;
    availability: string;
    reliabilityScore?: number;
    acceptanceRate?: number;
    cancellationRate?: number;
    onTimeRate?: number;
    activeBookingLoad?: number;
    totalOffersReceived?: number;
    totalOffersAccepted?: number;
    referralCode?: string;
    referredByCode?: string;
    referralCount?: number;
    referralEarningsMinor?: number;
    totalCompletedDeliveries?: number;
    customCommissionPercent?: number;
    onboardingMode?: string;
    createdAt?: string;
    updatedAt?: string;
  };
  documents: {
    id: string;
    documentType: string;
    documentNumber?: string;
    fileKey: string;
    fileUrl?: string;
    expiryDate?: string;
    status: string;
    rejectionReason?: string;
    createdAt?: string;
  }[];
  tankers: {
    id: string;
    vehicleNumber: string;
    vehicleCategory?: string;
    capacityLiters: number;
    supportsHalfTanker?: boolean;
    dailyAvailability?: boolean;
    availableTimeSlots?: string[];
    waterEligibility?: string[];
    rcNumber?: string;
    insuranceExpiryAt?: string;
    fitnessExpiryAt?: string;
    permitExpiryAt?: string;
    documentsVerified?: boolean;
    status: string;
    photoUrls?: string[];
    assignedDriverName?: string;
    assignedDriverMobile?: string;
  }[];
  drivers: {
    id: string;
    name: string;
    mobile: string;
    photoUrl?: string;
    licenceNumber?: string;
    licenceExpiryAt?: string;
    address?: string;
    assignedTankerVehicle?: string;
    assignedTankerCapacity?: number;
    permissions?: Record<string, boolean>;
    isActive: boolean;
  }[];
  wallet: {
    pendingBalanceMinor: number;
    availableBalanceMinor: number;
    onHoldBalanceMinor: number;
    settledTotalMinor: number;
    directCashPendingReconciliationMinor: number;
  };
  subscription: {
    id: string;
    planCode?: string;
    status?: string;
    validUntil?: string;
    remainingZeroCommQuota?: number;
  } | null;
  dailyDeliveries: BookingItemSummary[];
  recentBookings: BookingItemSummary[];
}

interface BookingItemSummary {
  id: string;
  bookingId: string;
  bookingCode: string;
  bookingType: string;
  scheduledDate?: string;
  scheduledSlotLabel?: string;
  customerName: string;
  customerMobile: string;
  deliveryAddress: string;
  capacityLiters: number;
  variant: string;
  waterCategory: string;
  status: string;
  totalMinor: number;
  commissionMinor: number;
  supplierNetEarningMinor: number;
  remainingPaymentStatus: string;
  tankerVehicle?: string;
  driverName?: string;
  driverMobile?: string;
  createdAt: string;
  deliveredAt?: string;
}

type DetailTab = 'overview' | 'daily' | 'fleet' | 'drivers' | 'docs' | 'wallet';

function statusTone(status: string): PillTone {
  const s = (status || '').toUpperCase();
  if (['APPROVED', 'VERIFIED', 'AVAILABLE', 'COMPLETED', 'ACTIVE', 'ONLINE'].includes(s))
    return 'green';
  if (['ASSIGNED', 'DRIVER_ASSIGNED', 'SUPPLIER_ASSIGNED', 'IN_TRANSIT', 'ARRIVED'].includes(s))
    return 'blue';
  if (s.includes('PENDING') || s === 'UNDER_REVIEW' || s === 'MAINTENANCE') return 'amber';
  if (['REJECTED', 'SUSPENDED', 'CANCELLED', 'EXPIRED'].includes(s)) return 'rose';
  return 'slate';
}

function fmtDate(val?: string) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function resolveFullUrl(url?: string) {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  const origin = API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '');
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function SupplierDetailDrawer({
  supplierId,
  onClose,
  onAction,
  actionPending,
}: {
  supplierId: string | null;
  onClose: () => void;
  onAction: (id: string, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED', notes?: string) => void;
  actionPending?: boolean;
}) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [noteInput, setNoteInput] = useState('');
  const [previewImg, setPreviewImg] = useState<{ title: string; url: string } | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-supplier-detail', supplierId],
    queryFn: async () =>
      (await adminHttpClient.get<SupplierDetailResponse>(`/admin/suppliers/${supplierId}`)).data,
    enabled: Boolean(supplierId),
  });

  if (!supplierId) return null;

  const sup = data?.supplier;
  const tankers = data?.tankers ?? [];
  const drivers = data?.drivers ?? [];
  const docs = data?.documents ?? [];
  const daily = data?.dailyDeliveries ?? [];
  const recent = data?.recentBookings ?? [];
  const wallet = data?.wallet;

  const ownerPhoto = resolveFullUrl(sup?.ownerPhotoUrl);
  const aadhaarPhoto = resolveFullUrl(sup?.aadhaarPhotoUrl);
  const panPhoto = resolveFullUrl(sup?.panPhotoUrl);

  const initials = (sup?.businessName || sup?.ownerName || 'SP')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isFleet = sup?.supplierType === 'MULTIPLE_TANKER_OWNER' || tankers.length > 1;
  const coords = sup?.serviceLocation?.coordinates;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#02261C]/50 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-3xl flex-col bg-[#F4F8F6] shadow-2xl">
        {/* Top Emerald Drawer Header */}
        <div className="shrink-0 bg-[#02261C] px-6 py-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {ownerPhoto ? (
                <button
                  type="button"
                  onClick={() => setPreviewImg({ title: 'Owner Photo', url: ownerPhoto })}
                  className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl border-2 border-[#34D399]/60"
                  title="Click to view full owner photo"
                >
                  <img src={ownerPhoto} alt={sup?.ownerName || 'Owner'} className="h-full w-full object-cover" />
                </button>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10A37F] to-[#059669] text-base font-extrabold text-white shadow">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-lg font-extrabold tracking-tight">
                    {sup?.businessName || 'Loading supplier...'}
                  </h2>
                  {sup && (
                    <StatusPill
                      label={sup.verificationStatus.replace(/_/g, ' ')}
                      tone={statusTone(sup.verificationStatus)}
                    />
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-emerald-100/80">
                  {sup?.ownerName && (
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3.5 w-3.5" /> {sup.ownerName}
                    </span>
                  )}
                  {sup?.mobile && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" /> {sup.mobile}
                    </span>
                  )}
                  {sup?.cityName && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {sup.cityName}
                    </span>
                  )}
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-emerald-100">
                    {isFleet ? 'Multiple Tanker / Fleet' : 'Individual Owner'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-white/10 p-2 text-emerald-100 transition hover:bg-white/20 hover:text-white"
              aria-label="Close supplier details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Quick Verification Actions Bar */}
          {sup && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Optional verification / rejection note..."
                className="min-w-[200px] flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-emerald-200/60 focus:border-[#34D399] focus:bg-white/15 focus:outline-none focus:ring-0"
              />
              <div className="flex flex-wrap items-center gap-2">
                {sup.verificationStatus !== 'APPROVED' && (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => onAction(sup.id, 'APPROVED', noteInput.trim() || undefined)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#059669] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                )}
                {sup.verificationStatus !== 'REJECTED' && (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => onAction(sup.id, 'REJECTED', noteInput.trim() || undefined)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#DC2626] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#B91C1C] disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                )}
                {sup.verificationStatus !== 'SUSPENDED' && (
                  <button
                    type="button"
                    disabled={actionPending}
                    onClick={() => onAction(sup.id, 'SUSPENDED', noteInput.trim() || undefined)}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
                  >
                    <Pause className="h-3.5 w-3.5" /> Suspend
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Navigation Tabs */}
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#DCE6E2] bg-white px-5 py-2">
          {(
            [
              ['overview', 'All KYC & Info', Building2],
              ['docs', `Photos & Docs (${docs.length + (ownerPhoto ? 1 : 0) + (aadhaarPhoto ? 1 : 0) + (panPhoto ? 1 : 0)})`, FileCheck2],
              ['daily', `Daily Supply (${daily.length})`, Calendar],
              ['fleet', `Tankers (${tankers.length})`, Truck],
              ['drivers', `Drivers (${drivers.length})`, Users],
              ['wallet', 'Wallet', Wallet],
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

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-12 text-center text-sm text-slate-400">
              Loading full supplier details...
            </div>
          ) : isError || !sup ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-xs font-semibold text-rose-700">
              Could not load supplier details. Please try again.
            </div>
          ) : (
            <>
              {/* TAB: OVERVIEW / ALL KYC INFO */}
              {tab === 'overview' && (
                <div className="space-y-4">
                  {/* Performance Strip */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#CBEED8] bg-[#EAFBF1] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">Reliability</div>
                      <div className="mt-1 text-2xl font-extrabold text-[#047857]">
                        {sup.reliabilityScore ?? 0}%
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#CFE2FC] bg-[#EDF5FF] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">On-Time Rate</div>
                      <div className="mt-1 text-2xl font-extrabold text-[#1D4ED8]">
                        {sup.onTimeRate ?? 0}%
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#FBE6B4] bg-[#FFF9E8] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">Acceptance</div>
                      <div className="mt-1 text-2xl font-extrabold text-[#B45309]">
                        {sup.acceptanceRate ?? 0}%
                      </div>
                    </div>
                    <div className="rounded-2xl border border-[#E0D4FC] bg-[#F4F0FF] p-3.5">
                      <div className="text-[11px] font-semibold text-slate-600">
                        Total Completed
                      </div>
                      <div className="mt-1 text-2xl font-extrabold text-[#6D28D9]">
                        {sup.totalCompletedDeliveries ?? 0}
                      </div>
                    </div>
                  </div>

                  {/* Owner & Personal Details */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-4">
                      <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#059669]">
                        <User className="h-4 w-4" /> Personal &amp; Contact Details
                      </h3>
                      <div className="space-y-2 text-xs">
                        <Row label="Full Name" value={sup.ownerName} />
                        <Row
                          label="Mobile Number"
                          value={
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3 text-slate-400" /> {sup.mobile || '—'}
                            </span>
                          }
                        />
                        <Row
                          label="Email"
                          value={
                            sup.email ? (
                              <span className="inline-flex items-center gap-1 break-all">
                                <Mail className="h-3 w-3 shrink-0 text-slate-400" /> {sup.email}
                              </span>
                            ) : (
                              '—'
                            )
                          }
                        />
                        <Row
                          label="Account Type"
                          value={isFleet ? 'Multiple Tanker / Fleet Owner' : 'Individual Owner'}
                        />
                        <Row
                          label="Residential Address"
                          value={sup.residentialAddress || sup.businessAddress}
                        />
                        <Row
                          label="City / State / PIN"
                          value={[sup.city || sup.cityName, sup.state || sup.stateName, sup.pincode]
                            .filter(Boolean)
                            .join(', ')}
                        />
                        <Row label="Onboarding Mode" value={sup.onboardingMode || 'SELF'} />
                        <Row label="Registered On" value={fmtDate(sup.createdAt)} />
                      </div>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-4">
                      <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#059669]">
                        <Building2 className="h-4 w-4" /> Business &amp; Service Address
                      </h3>
                      <div className="space-y-2 text-xs">
                        <Row label="Business Name" value={sup.businessName} />
                        <Row label="Business Type" value={sup.businessType} />
                        <Row label="Full Business Address" value={sup.businessAddress} />
                        <Row
                          label="Operating City"
                          value={`${sup.cityName || '—'}${sup.cityCode ? ` (${sup.cityCode})` : ''}`}
                        />
                        {coords && coords.length === 2 && (
                          <Row
                            label="GPS Coordinates"
                            value={`${coords[1].toFixed(5)}, ${coords[0].toFixed(5)}`}
                            mono
                          />
                        )}
                        <Row
                          label="Commission"
                          value={
                            sup.customCommissionPercent !== undefined
                              ? `${sup.customCommissionPercent}% (Custom)`
                              : 'City Default'
                          }
                        />
                        <Row
                          label="Availability"
                          value={
                            <StatusPill
                              label={sup.availability}
                              tone={sup.availability === 'ONLINE' ? 'green' : 'slate'}
                            />
                          }
                        />
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500">
                            Assigned Zones
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(sup.zones ?? []).length > 0 ? (
                              sup.zones!.map((z) => (
                                <span
                                  key={z.id}
                                  className="rounded-full bg-[#EDF5FF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]"
                                >
                                  {z.name}
                                  {z.radiusKm ? ` (${z.radiusKm}km)` : ''}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-slate-400">All city zones</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Full KYC Numbers & Bank Details */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-3 rounded-2xl border border-[#CBEAD9] bg-[#F6FCF9] p-4">
                      <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#059669]">
                        <ShieldCheck className="h-4 w-4" /> KYC Details (App Registration)
                      </h3>
                      <div className="space-y-2 text-xs">
                        <Row
                          label="PAN Number"
                          value={sup.panNumber || sup.panMasked}
                          mono
                          highlight
                        />
                        <Row
                          label="Aadhaar / ID Number"
                          value={sup.aadhaarNumber || sup.aadhaarMasked}
                          mono
                          highlight
                        />
                        <Row label="GST Number" value={sup.gstNumber} mono />
                        <Row label="Referral Code" value={sup.referralCode || '—'} mono highlight />
                        <Row
                          label="Total Referrals"
                          value={`${sup.referralCount ?? 0} partners`}
                        />
                        <Row
                          label="Referral Earnings"
                          value={`₹${Math.round((sup.referralEarningsMinor ?? 0) / 100).toLocaleString('en-IN')}`}
                        />
                        <Row label="Referred By" value={sup.referredByCode || '—'} mono />
                        <Row
                          label="Verified By"
                          value={sup.verifiedByName || sup.verifiedByEmail || '—'}
                        />
                        <Row label="Verified On" value={fmtDate(sup.verifiedAt)} />
                        {sup.verificationNotes && (
                          <div className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-[11px] text-slate-700">
                            <strong>Admin Note:</strong> {sup.verificationNotes}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-4">
                      <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#059669]">
                        <Landmark className="h-4 w-4" /> Bank &amp; Payout Details
                      </h3>
                      <div className="space-y-2 text-xs">
                        <Row
                          label="Account Holder"
                          value={sup.bankDetails?.accountHolderName}
                        />
                        <Row label="Bank Name" value={sup.bankDetails?.bankName} />
                        <Row
                          label="Account Number"
                          value={
                            sup.bankDetails?.accountNumber || sup.bankDetails?.accountNumberMasked
                          }
                          mono
                          highlight
                        />
                        <Row label="IFSC Code" value={sup.bankDetails?.ifscCode} mono />
                        <Row label="UPI ID" value={sup.bankDetails?.upiId} mono />
                        <Row
                          label="Subscription"
                          value={
                            data?.subscription ? (
                              <StatusPill
                                label={`${data.subscription.planCode || 'Active'} (${data.subscription.status})`}
                                tone="green"
                              />
                            ) : (
                              'Standard (No Active Plan)'
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick KYC Photo Previews right on Overview */}
                  {(ownerPhoto || aadhaarPhoto || panPhoto) && (
                    <div className="rounded-2xl border border-[#E2EAE6] bg-white p-4">
                      <h3 className="mb-3 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#059669]">
                        <ImageIcon className="h-4 w-4" /> Uploaded KYC Photos
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-3">
                        {ownerPhoto && (
                          <PhotoTile
                            label="Owner Photo"
                            url={ownerPhoto}
                            onZoom={() => setPreviewImg({ title: 'Owner Photo', url: ownerPhoto })}
                          />
                        )}
                        {aadhaarPhoto && (
                          <PhotoTile
                            label="Aadhaar / ID Card"
                            url={aadhaarPhoto}
                            onZoom={() =>
                              setPreviewImg({ title: 'Aadhaar / ID Card', url: aadhaarPhoto })
                            }
                          />
                        )}
                        {panPhoto && (
                          <PhotoTile
                            label="PAN Card"
                            url={panPhoto}
                            onZoom={() => setPreviewImg({ title: 'PAN Card', url: panPhoto })}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: PHOTOS & KYC DOCUMENTS */}
              {tab === 'docs' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#E2EAE6] bg-white p-4">
                    <h3 className="mb-3 text-xs font-extrabold uppercase tracking-wide text-[#059669]">
                      Profile &amp; ID Card Uploads
                    </h3>
                    {!ownerPhoto && !aadhaarPhoto && !panPhoto ? (
                      <div className="rounded-xl bg-[#F4F8F6] p-5 text-center text-xs text-slate-500">
                        No profile, Aadhaar, or PAN photos uploaded from the app yet.
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-3">
                        {ownerPhoto && (
                          <PhotoTile
                            label="Owner Photo"
                            url={ownerPhoto}
                            onZoom={() => setPreviewImg({ title: 'Owner Photo', url: ownerPhoto })}
                          />
                        )}
                        {aadhaarPhoto && (
                          <PhotoTile
                            label="Aadhaar / ID Card"
                            url={aadhaarPhoto}
                            onZoom={() =>
                              setPreviewImg({ title: 'Aadhaar / ID Card', url: aadhaarPhoto })
                            }
                          />
                        )}
                        {panPhoto && (
                          <PhotoTile
                            label="PAN Card"
                            url={panPhoto}
                            onZoom={() => setPreviewImg({ title: 'PAN Card', url: panPhoto })}
                          />
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                      Vehicle / Additional Document Records ({docs.length})
                    </h3>
                    {docs.length === 0 ? (
                      <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-xs text-slate-400">
                        No separate document records uploaded yet.
                      </div>
                    ) : (
                      docs.map((doc) => {
                        const fullUrl = resolveFullUrl(doc.fileUrl);
                        return (
                          <div
                            key={doc.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2EAE6] bg-white p-4"
                          >
                            <div className="flex items-start gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
                                <FileText className="h-4 w-4" />
                              </div>
                              <div>
                                <div className="font-bold text-[#0F172A]">
                                  {doc.documentType.replace(/_/g, ' ')}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Number: <strong>{doc.documentNumber || '—'}</strong> · Expiry:{' '}
                                  {fmtDate(doc.expiryDate)}
                                </div>
                                {doc.rejectionReason && (
                                  <div className="mt-0.5 text-[11px] font-semibold text-rose-600">
                                    Reason: {doc.rejectionReason}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusPill label={doc.status} tone={statusTone(doc.status)} />
                              {fullUrl && (
                                <a
                                  href={fullUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-bold text-[#064E3B] hover:bg-[#EAFBF1]"
                                >
                                  <ExternalLink className="h-3 w-3" /> Open
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB: DAILY SUPPLY & BOOKINGS */}
              {tab === 'daily' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-3 text-xs font-medium text-[#065F46]">
                    <strong>Today / Active Daily Assigned Supply:</strong> Showing all active,
                    scheduled-for-today, and ongoing tanker deliveries assigned to this supplier.
                  </div>

                  {daily.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-xs text-slate-400">
                      No active or daily deliveries assigned to this supplier right now.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {daily.map((b) => (
                        <div
                          key={b.id}
                          className="rounded-2xl border border-[#CBEAD9] bg-white p-4 shadow-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EEF3F0] pb-2.5">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-extrabold text-[#059669]">
                                  {b.bookingCode}
                                </span>
                                <StatusPill
                                  label={b.bookingType}
                                  tone={b.bookingType === 'INSTANT' ? 'purple' : 'blue'}
                                  dot={false}
                                />
                                <StatusPill
                                  label={b.status.replace(/_/g, ' ')}
                                  tone={statusTone(b.status)}
                                />
                              </div>
                              <div className="mt-1 text-xs font-bold text-[#0F172A]">
                                {b.capacityLiters.toLocaleString('en-IN')} L ({b.variant}) ·{' '}
                                {b.waterCategory}
                              </div>
                            </div>
                            <div className="text-right text-xs">
                              <div className="font-extrabold text-[#0F172A]">
                                {formatCurrencyMinor(b.totalMinor)}
                              </div>
                              <div className="text-[11px] font-semibold text-[#059669]">
                                Net: {formatCurrencyMinor(b.supplierNetEarningMinor)}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 grid gap-3 text-xs sm:grid-cols-3">
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-400">
                                Delivery Location
                              </div>
                              <div className="mt-0.5 font-semibold text-[#0F172A]">
                                {b.customerName}
                              </div>
                              {b.customerMobile && (
                                <div className="text-[11px] text-slate-500">{b.customerMobile}</div>
                              )}
                              <div className="mt-0.5 text-[11px] text-slate-600">
                                {b.deliveryAddress || '—'}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-400">
                                Schedule / Slot
                              </div>
                              <div className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                                <Clock className="h-3 w-3 text-[#059669]" />
                                {b.scheduledDate || fmtDate(b.createdAt)}
                              </div>
                              {b.scheduledSlotLabel && (
                                <div className="text-[11px] text-slate-600">
                                  {b.scheduledSlotLabel}
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-400">
                                Tanker &amp; Driver
                              </div>
                              <div className="mt-0.5 font-mono font-semibold text-[#0F172A]">
                                {b.tankerVehicle || 'Not assigned'}
                              </div>
                              <div className="text-[11px] text-slate-600">
                                {b.driverName || 'No driver assigned'}
                                {b.driverMobile ? ` · ${b.driverMobile}` : ''}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Full History Table */}
                  <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white">
                    <div className="border-b border-[#EEF3F0] px-4 py-3 text-xs font-extrabold text-[#0F172A]">
                      Recent Delivery History ({recent.length})
                    </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-collapse text-left text-xs">
                        <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                          <tr>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">Booking</th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">Location</th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">Tanker</th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">Amount</th>
                            <th className="border border-[#B4CABF] px-3.5 py-2.5 font-bold">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recent.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                                No deliveries recorded yet.
                              </td>
                            </tr>
                          ) : (
                            recent.map((b) => (
                              <tr key={b.id} className="hover:bg-[#F5FBF8]">
                                <td className="px-3.5 py-2.5">
                                  <div className="font-mono font-bold text-[#059669]">
                                    {b.bookingCode}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {fmtDate(b.createdAt)}
                                  </div>
                                </td>
                                <td className="max-w-[200px] truncate px-3.5 py-2.5 text-slate-600">
                                  {b.deliveryAddress || b.customerName}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <div className="font-semibold text-[#0F172A]">
                                    {b.capacityLiters.toLocaleString('en-IN')} L
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {b.tankerVehicle || '—'}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 font-bold text-[#0F172A]">
                                  {formatCurrencyMinor(b.totalMinor)}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <StatusPill
                                    label={b.status.replace(/_/g, ' ')}
                                    tone={statusTone(b.status)}
                                  />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: FLEET TANKERS */}
              {tab === 'fleet' && (
                <div className="space-y-3">
                  {tankers.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-xs text-slate-400">
                      No tankers registered under this supplier.
                    </div>
                  ) : (
                    tankers.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-[#E2EAE6] bg-white p-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
                              <Truck className="h-5 w-5" />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-extrabold text-[#0F172A]">
                                  {t.vehicleNumber}
                                </span>
                                <StatusPill
                                  label={t.status.replace(/_/g, ' ')}
                                  tone={statusTone(t.status)}
                                />
                                <StatusPill
                                  label={t.documentsVerified ? 'Docs Verified' : 'Docs Pending'}
                                  tone={t.documentsVerified ? 'green' : 'amber'}
                                  dot={false}
                                />
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                                  <Droplet className="h-3.5 w-3.5 text-[#059669]" />
                                  {t.capacityLiters.toLocaleString('en-IN')} L
                                  {t.supportsHalfTanker ? ' (Half/Full)' : ' (Full)'}
                                </span>
                                <span>{t.vehicleCategory || 'WATER_TANKER'}</span>
                                <span>Daily Available: {t.dailyAvailability ? 'Yes' : 'No'}</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid gap-3 border-t border-[#EEF3F0] pt-3 text-xs sm:grid-cols-3">
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">
                              Assigned Driver
                            </div>
                            <div className="mt-0.5 font-semibold text-[#0F172A]">
                              {t.assignedDriverName || 'Unassigned'}
                            </div>
                            {t.assignedDriverMobile && (
                              <div className="text-[11px] text-slate-500">
                                {t.assignedDriverMobile}
                              </div>
                            )}
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">
                              RC &amp; Expiry Dates
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-600">
                              RC: {t.rcNumber || '—'} · Ins: {fmtDate(t.insuranceExpiryAt)}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              Fit: {fmtDate(t.fitnessExpiryAt)} · Permit:{' '}
                              {fmtDate(t.permitExpiryAt)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase text-slate-400">
                              Daily Time Slots
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {(t.availableTimeSlots ?? []).map((slot) => (
                                <span
                                  key={slot}
                                  className="rounded-md bg-[#F4F8F6] px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                                >
                                  {slot}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {(t.photoUrls ?? []).length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EEF3F0] pt-3">
                            {t.photoUrls!.map((p, idx) => {
                              const u = resolveFullUrl(p);
                              if (!u) return null;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    setPreviewImg({
                                      title: `${t.vehicleNumber} Photo ${idx + 1}`,
                                      url: u,
                                    })
                                  }
                                  className="h-16 w-24 overflow-hidden rounded-xl border border-[#DCE6E2] hover:opacity-90"
                                >
                                  <img src={u} alt={t.vehicleNumber} className="h-full w-full object-cover" />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB: DRIVERS */}
              {tab === 'drivers' && (
                <div className="space-y-3">
                  {drivers.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-xs text-slate-400">
                      No drivers added by this supplier yet.
                    </div>
                  ) : (
                    drivers.map((d) => {
                      const dPhoto = resolveFullUrl(d.photoUrl);
                      return (
                        <div
                          key={d.id}
                          className="rounded-2xl border border-[#E2EAE6] bg-white p-4 shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              {dPhoto ? (
                                <img
                                  src={dPhoto}
                                  alt={d.name}
                                  className="h-10 w-10 rounded-full border border-[#DCE6E2] object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#DBEAFE] text-xs font-extrabold text-[#1D4ED8]">
                                  {(d.name || 'D').slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-[#0F172A]">{d.name}</span>
                                  <StatusPill
                                    label={d.isActive ? 'Active' : 'Inactive'}
                                    tone={d.isActive ? 'green' : 'slate'}
                                  />
                                </div>
                                <div className="text-xs text-slate-500">
                                  {d.mobile} · Licence: {d.licenceNumber || '—'} (Exp:{' '}
                                  {fmtDate(d.licenceExpiryAt)})
                                </div>
                                {d.address && (
                                  <div className="text-[11px] text-slate-400">{d.address}</div>
                                )}
                              </div>
                            </div>
                            <div className="text-right text-xs">
                              <div className="font-mono font-bold text-[#059669]">
                                {d.assignedTankerVehicle || 'No tanker'}
                              </div>
                              {d.assignedTankerCapacity && (
                                <div className="text-[11px] text-slate-500">
                                  {d.assignedTankerCapacity.toLocaleString('en-IN')} L
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB: WALLET */}
              {tab === 'wallet' && wallet && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#CBEED8] bg-[#EAFBF1] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <Wallet className="h-4 w-4 text-[#059669]" /> Available Balance
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#047857]">
                      {formatCurrencyMinor(wallet.availableBalanceMinor)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#FBE6B4] bg-[#FFF9E8] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <Clock className="h-4 w-4 text-[#D97706]" /> Pending Balance
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#B45309]">
                      {formatCurrencyMinor(wallet.pendingBalanceMinor)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#CFE2FC] bg-[#EDF5FF] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <CheckCircle2 className="h-4 w-4 text-[#2563EB]" /> Total Settled
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#1D4ED8]">
                      {formatCurrencyMinor(wallet.settledTotalMinor)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#FBCFD4] bg-[#FFF0F1] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <CreditCard className="h-4 w-4 text-[#DC2626]" /> Direct Cash Pending Offset
                    </div>
                    <div className="mt-1.5 text-2xl font-extrabold text-[#B91C1C]">
                      {formatCurrencyMinor(wallet.directCashPendingReconciliationMinor)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-[#E2EAE6] bg-white p-4 sm:col-span-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                      <IndianRupee className="h-4 w-4 text-slate-500" /> On-Hold Balance
                    </div>
                    <div className="mt-1 text-xl font-extrabold text-[#0F172A]">
                      {formatCurrencyMinor(wallet.onHoldBalanceMinor)}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Full-size Photo Lightbox */}
      {previewImg && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="max-h-[90vh] max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
              <span className="text-xs font-bold text-[#0F172A]">{previewImg.title}</span>
              <div className="flex items-center gap-2">
                <a
                  href={previewImg.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#E8F6EE] px-2.5 py-1 text-[11px] font-bold text-[#064E3B]"
                >
                  <ExternalLink className="h-3 w-3" /> Open Full
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImg(null)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <img
              src={previewImg.url}
              alt={previewImg.title}
              className="max-h-[78vh] w-full object-contain bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PhotoTile({
  label,
  url,
  onZoom,
}: {
  label: string;
  url: string;
  onZoom: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onZoom}
      className="group overflow-hidden rounded-xl border border-[#DCE6E2] bg-[#F8FBFA] text-left transition hover:border-[#059669] hover:shadow-sm"
    >
      <div className="relative h-28 w-full overflow-hidden bg-slate-100">
        <img
          src={url}
          alt={label}
          className="h-full w-full object-cover transition group-hover:scale-105"
        />
      </div>
      <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold text-[#0F172A]">
        <span>{label}</span>
        <ExternalLink className="h-3 w-3 text-[#059669]" />
      </div>
    </button>
  );
}

function Row({
  label,
  value,
  mono = false,
  highlight = false,
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-[11px] font-medium text-slate-500">{label}</span>
      <span
        className={`text-right font-semibold ${
          highlight ? 'rounded-md bg-[#E8F6EE] px-2 py-0.5 text-[#064E3B]' : 'text-[#0F172A]'
        } ${mono ? 'font-mono text-[11px]' : ''}`}
      >
        {value || '—'}
      </span>
    </div>
  );
}
