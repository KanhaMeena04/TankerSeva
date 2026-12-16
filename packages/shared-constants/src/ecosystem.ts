export const LEGAL_URLS = {
  WEBSITE_URL: 'https://www.4oclocktechnologies.in/tankerseva',
  PRIVACY_POLICY_URL: 'https://www.4oclocktechnologies.in/tankerseva/privacy',
  TERMS_URL: 'https://www.4oclocktechnologies.in/tankerseva/terms',
  ACCOUNT_DELETION_URL: 'https://www.4oclocktechnologies.in/tankerseva/delete-account',
  PARENT_COMPANY: '4 O\'Clock Technologies',
  PRODUCT_BRAND: 'TankerSeva',
} as const;

export const SUPPLIER_TYPES = {
  INDIVIDUAL_OWNER: 'INDIVIDUAL_OWNER',
  MULTIPLE_TANKER_OWNER: 'MULTIPLE_TANKER_OWNER',
} as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[keyof typeof SUPPLIER_TYPES];

export const DRIVER_PERMISSION_KEYS = {
  VIEW_ASSIGNED_BOOKINGS: 'viewAssignedBookings',
  VIEW_CUSTOMER_NAME: 'viewCustomerName',
  VIEW_CUSTOMER_MOBILE: 'viewCustomerMobile',
  VIEW_DELIVERY_ADDRESS: 'viewDeliveryAddress',
  USE_NAVIGATION: 'useNavigation',
  UPDATE_BOOKING_STATUS: 'updateBookingStatus',
  VIEW_PAYMENT_COLLECTION: 'viewPaymentCollection',
  CONFIRM_PAYMENT_COLLECTION: 'confirmPaymentCollection',
  UPLOAD_DELIVERY_PROOF: 'uploadDeliveryProof',
} as const;
export type DriverPermissionKey =
  (typeof DRIVER_PERMISSION_KEYS)[keyof typeof DRIVER_PERMISSION_KEYS];

export const DEFAULT_DRIVER_PERMISSIONS: Record<DriverPermissionKey, boolean> = {
  viewAssignedBookings: true,
  viewCustomerName: true,
  viewCustomerMobile: false,
  viewDeliveryAddress: true,
  useNavigation: true,
  updateBookingStatus: true,
  viewPaymentCollection: true,
  confirmPaymentCollection: true,
  uploadDeliveryProof: true,
};

export const CUSTOMER_ACCOUNT_TYPES = {
  RESIDENTIAL: 'RESIDENTIAL',
  BUSINESS: 'BUSINESS',
} as const;
export type CustomerAccountType =
  (typeof CUSTOMER_ACCOUNT_TYPES)[keyof typeof CUSTOMER_ACCOUNT_TYPES];

export const B2B_WATER_CATEGORIES = {
  POTABLE: 'POTABLE',
  GENERAL_UTILITY: 'GENERAL_UTILITY',
  CONSTRUCTION: 'CONSTRUCTION',
  INDUSTRIAL: 'INDUSTRIAL',
  OTHER: 'OTHER',
} as const;
export type B2BWaterCategory =
  (typeof B2B_WATER_CATEGORIES)[keyof typeof B2B_WATER_CATEGORIES];

export const B2B_BUSINESS_CATEGORIES = [
  'HOSPITAL',
  'HOTEL_RESORT',
  'RESTAURANT',
  'HOSTEL_PG',
  'SCHOOL_COLLEGE',
  'HOUSING_SOCIETY',
  'APARTMENT',
  'FACTORY_INDUSTRIAL',
  'CONSTRUCTION',
  'CORPORATE_OFFICE',
  'COMMERCIAL_COMPLEX',
  'INSTITUTION',
] as const;
export type B2BBusinessCategory = (typeof B2B_BUSINESS_CATEGORIES)[number];

export const B2B_ORDER_TYPES = {
  ONE_TIME_BULK: 'ONE_TIME_BULK',
  SCHEDULED_BULK: 'SCHEDULED_BULK',
  MONTHLY_CONTRACT: 'MONTHLY_CONTRACT',
  ANNUAL_CONTRACT: 'ANNUAL_CONTRACT',
  MULTI_SITE_CONTRACT: 'MULTI_SITE_CONTRACT',
  PROJECT_BASED: 'PROJECT_BASED',
} as const;
export type B2BOrderType = (typeof B2B_ORDER_TYPES)[keyof typeof B2B_ORDER_TYPES];

export const B2B_CONTRACT_STATUSES = {
  DRAFT: 'DRAFT',
  ENQUIRY_SUBMITTED: 'ENQUIRY_SUBMITTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  QUOTATION_SENT: 'QUOTATION_SENT',
  NEGOTIATION: 'NEGOTIATION',
  ACCEPTED: 'ACCEPTED',
  PENDING_AGREEMENT: 'PENDING_AGREEMENT',
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
} as const;
export type B2BContractStatus =
  (typeof B2B_CONTRACT_STATUSES)[keyof typeof B2B_CONTRACT_STATUSES];

export const B2B_QUOTATION_STATUSES = {
  DRAFT: 'DRAFT',
  SENT: 'SENT',
  NEGOTIATION: 'NEGOTIATION',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
} as const;
export type B2BQuotationStatus =
  (typeof B2B_QUOTATION_STATUSES)[keyof typeof B2B_QUOTATION_STATUSES];

export const RECURRING_FREQUENCIES = {
  DAILY: 'DAILY',
  ALTERNATE_DAYS: 'ALTERNATE_DAYS',
  WEEKLY: 'WEEKLY',
  MULTIPLE_DAYS_WEEK: 'MULTIPLE_DAYS_WEEK',
  MONTHLY: 'MONTHLY',
  CUSTOM: 'CUSTOM',
} as const;
export type RecurringFrequency =
  (typeof RECURRING_FREQUENCIES)[keyof typeof RECURRING_FREQUENCIES];

export const RECURRING_SCHEDULE_STATUSES = {
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
} as const;
export type RecurringScheduleStatus =
  (typeof RECURRING_SCHEDULE_STATUSES)[keyof typeof RECURRING_SCHEDULE_STATUSES];

export const COMMISSION_BILLING_MODELS = {
  PERCENT_COMMISSION: 'PERCENT_COMMISSION',
  FIXED_BOOKING_FEE: 'FIXED_BOOKING_FEE',
  SUBSCRIPTION_REDUCED_FEE: 'SUBSCRIPTION_REDUCED_FEE',
  NEGOTIATED_CONTRACT: 'NEGOTIATED_CONTRACT',
} as const;
export type CommissionBillingModel =
  (typeof COMMISSION_BILLING_MODELS)[keyof typeof COMMISSION_BILLING_MODELS];

export const CUSTOMER_PLAN_TIERS = {
  BASIC: 'BASIC',
  SMART: 'SMART',
  PREMIUM: 'PREMIUM',
} as const;
export type CustomerPlanTier =
  (typeof CUSTOMER_PLAN_TIERS)[keyof typeof CUSTOMER_PLAN_TIERS];

export const SUPPLIER_PLAN_TIERS = {
  BASIC: 'BASIC',
  GROWTH: 'GROWTH',
  ENTERPRISE: 'ENTERPRISE',
} as const;
export type SupplierPlanTier =
  (typeof SUPPLIER_PLAN_TIERS)[keyof typeof SUPPLIER_PLAN_TIERS];
