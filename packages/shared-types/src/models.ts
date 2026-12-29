import type {
  AssignmentStatus,
  BookingItemStatus,
  BookingStatus,
  BookingType,
  CollectionMethod,
  DocumentType,
  ItemWaterCategory,
  NotificationChannel,
  NotificationEvent,
  PaymentProvider,
  PaymentPurpose,
  PaymentStatus,
  Permission,
  SettlementStatus,
  SubscriptionDuration,
  SupplierAvailability,
  SupplierVerificationStatus,
  SupportedLanguage,
  SupportTicketStatus,
  TankerStatus,
  UserRole,
  WalletTransactionType,
  WaterCategory,
} from '@tankerseva/shared-constants';
import type { GeoPoint } from './api.js';
import type { MinorCurrencyAmount } from './money.js';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
}

export interface UserDTO {
  id: string;
  mobile: string;
  email?: string;
  name: string;
  role: UserRole;
  permissions: Permission[];
  assignedCityIds: string[];
  language: SupportedLanguage;
  isActive: boolean;
  isBlocked: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface SavedAddressDTO {
  id: string;
  label: string;
  houseOrFlat: string;
  societyOrBuilding?: string;
  street?: string;
  landmark?: string;
  localityName?: string;
  cityId: string;
  zoneId?: string;
  pincode?: string;
  location: GeoPoint;
  contactName: string;
  contactMobile: string;
  deliveryInstructions?: string;
  parkingRestrictions?: string;
  isDefault: boolean;
}

export interface CityDTO {
  id: string;
  name: string;
  code: string;
  state: string;
  country: string;
  isActive: boolean;
  center: GeoPoint;
  defaultDeliveryRadiusKm: number;
  instantAdvancePercent?: number;
  scheduledAdvancePercent?: number;
  supplierCommissionPercent?: number;
  platformFeePercent?: number;
  taxPercent?: number;
  enabledWaterCategories: ItemWaterCategory[];
  enabledCapacitiesLiters: number[];
}

export interface ServiceZoneDTO {
  id: string;
  cityId: string;
  name: string;
  code: string;
  isActive: boolean;
  center: GeoPoint;
  geofencePolygon?: { type: 'Polygon'; coordinates: number[][][] };
  radiusKm: number;
  maxBookingsPerSlot: number;
}

export interface LocalityDTO {
  id: string;
  cityId: string;
  zoneId: string;
  name: string;
  pincode?: string;
  location: GeoPoint;
  isActive: boolean;
}

export interface PriceBreakdownDTO {
  basePriceMinor: MinorCurrencyAmount;
  deliveryChargeMinor?: MinorCurrencyAmount;
  distanceChargeMinor: MinorCurrencyAmount;
  peakSurchargeMinor: MinorCurrencyAmount;
  platformFeeMinor: MinorCurrencyAmount;
  otherChargesMinor: MinorCurrencyAmount;
  discountMinor: MinorCurrencyAmount;
  taxMinor: MinorCurrencyAmount;
  totalMinor: MinorCurrencyAmount;
  advancePercent: number;
  advanceAmountMinor: MinorCurrencyAmount;
  remainingAmountMinor: MinorCurrencyAmount;
  currency: string;
  pricingRuleId?: string;
}

export interface TankerCatalogItemDTO {
  id: string;
  cityId: string;
  zoneId?: string;
  capacityLiters: number;
  title: string;
  subtitle: string;
  description: string;
  badge?: string;
  imageUrl?: string;
  deliveryTimeLabel: string;
  supportsHalfTanker: boolean;
  fullBasePriceMinor: MinorCurrencyAmount;
  halfBasePriceMinor?: MinorCurrencyAmount;
  deliveryChargeMinor: MinorCurrencyAmount;
  perKmChargeMinor: MinorCurrencyAmount;
  freeDistanceKm: number;
  platformFeeMinor: MinorCurrencyAmount;
  otherChargesMinor: MinorCurrencyAmount;
  peakMultiplier: number;
  peakHourChargeMinor: MinorCurrencyAmount;
  peakHoursLabel?: string;
  isPeakHoursActive: boolean;
  taxPercent: number;
  instantAdvancePercent: number;
  scheduledAdvancePercent: number;
  fullTotalMinor: MinorCurrencyAmount;
  halfTotalMinor?: MinorCurrencyAmount;
  fullBreakdown: PriceBreakdownDTO;
  halfBreakdown?: PriceBreakdownDTO;
  sortOrder: number;
  isActive: boolean;
}

export interface PublicPricingCatalogDTO {
  city: CityDTO;
  tankers: TankerCatalogItemDTO[];
  instantDeliveryWindows: string[];
  scheduledSlots: Array<{
    code: string;
    label: string;
    startHour: number;
    endHour: number;
    maxCapacity: number;
    isActive: boolean;
  }>;
  feesSummary: {
    instantAdvancePercent: number;
    scheduledAdvancePercent: number;
    platformFeePercent: number;
    taxPercent: number;
    peakHourDefaultChargeMinor: MinorCurrencyAmount;
    peakHoursLabel: string;
    serviceHoursLabel: string;
    supportPhone: string;
    whatsappNumber: string;
    urgentDispatchEnabled?: boolean;
    urgentDispatchFeeMinor?: MinorCurrencyAmount;
  };
}

export interface BookingItemDTO {
  id: string;
  bookingId: string;
  waterCategory: ItemWaterCategory;
  capacityLiters: number;
  variant?: 'FULL' | 'HALF';
  status: BookingItemStatus;
  pricing: PriceBreakdownDTO;
  assignedSupplierId?: string;
  assignedTankerId?: string;
  assignedDriverId?: string;
  supplierVisibleToCustomerAt?: string;
  supplierDetailsVisible: boolean;
  supplierSnapshot?: {
    businessName: string;
    ownerName: string;
    mobile: string;
    vehicleNumber: string;
    driverName?: string;
    driverMobile?: string;
  };
  deliveryOtp?: string;
  estimatedArrivalMinutes?: number;
  deliveredAt?: string;
  remainingPaymentStatus: 'PENDING' | 'PAID';
  remainingCollectionMethod?: CollectionMethod;
}

export interface BookingDTO {
  id: string;
  bookingCode: string;
  customerId: string;
  cityId: string;
  zoneId?: string;
  bookingType: BookingType;
  waterCategory: WaterCategory;
  status: BookingStatus;
  scheduledDate?: string;
  scheduledSlotCode?: string;
  scheduledSlotLabel?: string;
  deliveryAddress: Omit<SavedAddressDTO, 'id' | 'isDefault'>;
  totalAmountMinor: MinorCurrencyAmount;
  advanceAmountMinor: MinorCurrencyAmount;
  remainingAmountMinor: MinorCurrencyAmount;
  advancePaidMinor: MinorCurrencyAmount;
  remainingPaidMinor: MinorCurrencyAmount;
  couponCode?: string;
  items: BookingItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface BookingAssignmentDTO {
  id: string;
  bookingId: string;
  bookingItemId: string;
  supplierId: string;
  tankerId?: string;
  driverId?: string;
  mode: 'AUTOMATIC' | 'MANUAL';
  status: AssignmentStatus;
  offeredAt: string;
  expiresAt?: string;
  respondedAt?: string;
  rejectionReason?: string;
  score: number;
}

export interface SupplierProfileDTO {
  id: string;
  userId: string;
  ownerName: string;
  mobile: string;
  email?: string;
  businessName: string;
  businessType: string;
  businessAddress: string;
  cityId: string;
  zoneIds: string[];
  serviceLocation: GeoPoint;
  panNumber: string;
  gstNumber?: string;
  verificationStatus: SupplierVerificationStatus;
  availability: SupplierAvailability;
  reliabilityScore: number;
  acceptanceRate: number;
  cancellationRate: number;
  onTimeRate: number;
  activeBookingLoad: number;
  customCommissionPercent?: number;
  onboardingMode: 'SELF' | 'ADMIN';
  createdAt: string;
}

export interface SupplierDocumentDTO {
  id: string;
  supplierId: string;
  tankerId?: string;
  driverId?: string;
  documentType: DocumentType;
  documentNumber?: string;
  fileKey: string;
  fileUrl?: string;
  expiryDate?: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  rejectionReason?: string;
}

export interface TankerDTO {
  id: string;
  supplierId: string;
  cityId: string;
  vehicleNumber: string;
  vehicleCategory: string;
  capacityLiters: number;
  waterEligibility: ItemWaterCategory[];
  status: TankerStatus;
  assignedDriverId?: string;
  currentLocation?: GeoPoint;
  documentsVerified: boolean;
  documentExpiryAt?: string;
}

export interface DriverDTO {
  id: string;
  userId: string;
  supplierId: string;
  name: string;
  mobile: string;
  licenceNumber: string;
  licenceExpiryAt?: string;
  assignedTankerId?: string;
  isActive: boolean;
}

export interface PaymentTransactionDTO {
  id: string;
  bookingId: string;
  bookingItemId?: string;
  userId: string;
  provider: PaymentProvider;
  purpose: PaymentPurpose;
  status: PaymentStatus;
  amountMinor: MinorCurrencyAmount;
  currency: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface WalletAccountDTO {
  id: string;
  supplierId: string;
  pendingBalanceMinor: MinorCurrencyAmount;
  availableBalanceMinor: MinorCurrencyAmount;
  onHoldBalanceMinor: MinorCurrencyAmount;
  settledTotalMinor: MinorCurrencyAmount;
  directCashPendingReconciliationMinor: MinorCurrencyAmount;
  currency: string;
}

export interface WalletTransactionDTO {
  id: string;
  walletId: string;
  supplierId: string;
  bookingId?: string;
  bookingItemId?: string;
  transactionType: WalletTransactionType;
  direction: 'CREDIT' | 'DEBIT';
  amountMinor: MinorCurrencyAmount;
  referenceId: string;
  description: string;
  settlementStatus: 'N/A' | 'PENDING' | 'SETTLED';
  createdAt: string;
}

export interface SettlementDTO {
  id: string;
  batchCode: string;
  supplierId: string;
  periodStart: string;
  periodEnd: string;
  grossBookingMinor: MinorCurrencyAmount;
  commissionMinor: MinorCurrencyAmount;
  premiumExemptionMinor: MinorCurrencyAmount;
  directCollectionOffsetMinor: MinorCurrencyAmount;
  refundAdjustmentMinor: MinorCurrencyAmount;
  netPayableMinor: MinorCurrencyAmount;
  status: SettlementStatus;
  payoutReference?: string;
  processedAt?: string;
}

export interface SubscriptionPlanDTO {
  id: string;
  name: string;
  code: string;
  description?: string;
  priceMinor: MinorCurrencyAmount;
  duration: SubscriptionDuration;
  durationDays: number;
  commissionPercent: number;
  monthlyBookingQuota: number;
  zeroCommissionQuota: number;
  priorityBoost: number;
  cityIds: string[];
  eligibleTankerCapacities: number[];
  gracePeriodDays: number;
  autoRenewSupported: boolean;
  benefits: string[];
  isActive: boolean;
}

export interface SupplierSubscriptionDTO {
  id: string;
  supplierId: string;
  planId: string;
  planSnapshotName: string;
  status: 'ACTIVE' | 'EXPIRED' | 'GRACE_PERIOD' | 'CANCELLED' | 'PENDING_PAYMENT';
  startsAt: string;
  expiresAt: string;
  graceEndsAt: string;
  zeroCommissionQuotaTotal: number;
  zeroCommissionQuotaUsed: number;
  commissionPercent: number;
  autoRenew: boolean;
}

export interface TrackingPointDTO {
  bookingId: string;
  bookingItemId: string;
  location: GeoPoint;
  heading?: number;
  speedKmh?: number;
  etaMinutes?: number;
  recordedAt: string;
}

export interface NotificationDTO {
  id: string;
  userId: string;
  event: NotificationEvent;
  channel: NotificationChannel;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

export interface SupportTicketDTO {
  id: string;
  ticketCode: string;
  userId: string;
  role: UserRole;
  bookingId?: string;
  category: string;
  subject: string;
  description: string;
  status: SupportTicketStatus;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  resolutionNotes?: string;
  createdAt: string;
}

export interface AuditLogDTO {
  id: string;
  actorUserId: string;
  actorRole: UserRole;
  action: string;
  resourceType: string;
  resourceId: string;
  cityId?: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  correlationId?: string;
  createdAt: string;
}

export interface SocietyPlanRequestDTO {
  id: string;
  requestCode: string;
  customerId: string;
  cityId: string;
  cityName: string;
  societyName: string;
  registrationOrGstin?: string;
  totalFlatsOrUnits?: number;
  fullAddress: string;
  localityName?: string;
  pincode?: string;
  gateInstructions?: string;
  authorisedPersonName: string;
  authorisedDesignation?: string;
  authorisedPersonMobile: string;
  contactPersonName: string;
  contactPersonMobile: string;
  deliveriesPerWeek: number;
  capacityLiters: number;
  tankersPerDelivery: number;
  preferredTimeWindow: string;
  monthlyTrips: number;
  estimatedMonthlyMinor: number;
  priorityTier: 'PRIORITY_SOCIETY';
  directSupplierDispatch: boolean;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  adminReviewNotes?: string;
  reviewedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocietyProgramPackageDTO {
  id: string;
  code: string;
  name: string;
  badge?: string;
  recommendedFor: string;
  capacityLiters: number;
  deliveriesPerWeek: number;
  tankersPerDelivery: number;
  discountPercent: number;
  description: string;
  highlights: string[];
  isActive: boolean;
  standardUnitPriceMinor?: MinorCurrencyAmount;
  discountedUnitPriceMinor?: MinorCurrencyAmount;
  estimatedMonthlyMinor?: MinorCurrencyAmount;
}

export interface SocietyProgramConfigDTO {
  id: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  approvalPolicyTitle: string;
  approvalPolicyDescription: string;
  societyDiscountPercent: number;
  allowedCapacitiesLiters: number[];
  deliveriesPerWeekOptions: number[];
  tankersPerDeliveryOptions: number[];
  timeWindows: string[];
  features: Array<{
    icon: string;
    title: string;
    desc: string;
  }>;
  workflowSteps: Array<{
    stepNumber: number;
    title: string;
    description: string;
  }>;
  packages: SocietyProgramPackageDTO[];
  liveRatesByCapacity?: Record<string, {
    standardUnitMinor: MinorCurrencyAmount;
    discountedUnitMinor: MinorCurrencyAmount;
  }>;
}
