import type {
  B2BBusinessCategory,
  B2BContractStatus,
  B2BOrderType,
  B2BQuotationStatus,
  B2BWaterCategory,
  CommissionBillingModel,
  CustomerAccountType,
  CustomerPlanTier,
  DriverPermissionKey,
  RecurringFrequency,
  RecurringScheduleStatus,
  SupplierPlanTier,
  SupplierType,
} from '@tankerseva/shared-constants';

export type DriverPermissionsDTO = Record<DriverPermissionKey, boolean>;

export interface DriverDetailDTO {
  id: string;
  userId: string;
  supplierId: string;
  name: string;
  mobile: string;
  photoFileKey?: string;
  assignedTankerId?: string;
  permissions: DriverPermissionsDTO;
  isActive: boolean;
  createdAt: string;
}

export interface CustomerSubscriptionPlanDTO {
  id: string;
  name: string;
  code: string;
  tier: CustomerPlanTier;
  description?: string;
  priceMinor: number;
  durationDays: number;
  deliveryDiscountPercent: number;
  platformFeeDiscountPercent: number;
  priorityLevel: number;
  maxSavedAddresses: number;
  allowRecurringSchedules: boolean;
  benefits: string[];
  isActive: boolean;
}

export interface RecurringScheduleDTO {
  id: string;
  customerId: string;
  subscriptionId?: string;
  cityId: string;
  addressId?: string;
  capacityLiters: number;
  variant: 'HALF' | 'FULL';
  frequency: RecurringFrequency;
  daysOfWeek?: number[];
  preferredTimeSlot: string;
  startDate: string;
  endDate?: string;
  totalDeliveriesPlanned?: number;
  deliveriesGenerated: number;
  paymentMethod: 'ONLINE_GATEWAY' | 'CASH_ON_DELIVERY';
  specialInstructions?: string;
  status: RecurringScheduleStatus;
  nextRunAt?: string;
  lastGeneratedAt?: string;
  createdAt: string;
}

export interface BusinessSiteDTO {
  id: string;
  label: string;
  siteManagerName: string;
  siteManagerMobile: string;
  address: string;
  cityId: string;
  pincode?: string;
  dailyTankerRequirement?: number;
  preferredCapacityLiters?: number;
  isDefault: boolean;
}

export interface B2BEnquiryDTO {
  id: string;
  enquiryCode: string;
  customerId: string;
  businessName: string;
  businessCategory: B2BBusinessCategory;
  orderType: B2BOrderType;
  contactPerson: string;
  mobile: string;
  email?: string;
  gstin?: string;
  primaryLocation: string;
  additionalSitesCount: number;
  waterCategory: B2BWaterCategory;
  dailyWaterLiters: number;
  monthlyWaterLiters: number;
  requiredTankerCapacity: number;
  dailyTankerCount: number;
  preferredDeliveryTime: string;
  supplyFrequency: string;
  contractDurationMonths: number;
  specialRequirements?: string;
  status: B2BContractStatus;
  createdAt: string;
}

export interface B2BQuotationDTO {
  id: string;
  quotationCode: string;
  enquiryId: string;
  customerId: string;
  waterCategory: B2BWaterCategory;
  tankerCapacityLiters: number;
  dailyTankerCount: number;
  deliveryScheduleLabel: string;
  perTankerPriceMinor: number;
  deliveryChargeMinor: number;
  taxPercent: number;
  monthlyEstimateMinor: number;
  contractDurationMonths: number;
  paymentTerms: string;
  serviceLevelTerms: string;
  backupSupplierArrangement?: string;
  validUntil: string;
  status: B2BQuotationStatus;
  customerRemarks?: string;
  createdAt: string;
}

export interface B2BContractDTO {
  id: string;
  contractNumber: string;
  enquiryId?: string;
  quotationId?: string;
  customerId: string;
  businessName: string;
  waterCategory: B2BWaterCategory;
  tankerCapacityLiters: number;
  dailyTankerCount: number;
  perTankerPriceMinor: number;
  monthlyEstimateMinor: number;
  allocatedSupplierIds: string[];
  startDate: string;
  endDate: string;
  status: B2BContractStatus;
  deliveriesCompleted: number;
  createdAt: string;
}

export interface SupplierRegistrationV2Payload {
  supplierType: SupplierType;
  ownerName: string;
  businessName: string;
  address: string;
  city: string;
  cityId: string;
  state: string;
  pincode: string;
  aadhaarNumber: string;
  panNumber: string;
  ownerPhotoFileKey?: string;
  aadhaarPhotoFileKey?: string;
  panPhotoFileKey?: string;
  tankers: Array<{
    vehicleNumber: string;
    capacityLiters: number;
    vehicleCategory: string;
    supportsHalfTanker: boolean;
    dailyAvailability: boolean;
    availableTimeSlots: string[];
    photoKeys: string[];
  }>;
}

export interface CommercialPolicyDTO {
  billingModel: CommissionBillingModel;
  defaultCommissionPercent: number;
  defaultFixedFeeMinor: number;
  planTier?: SupplierPlanTier;
  customerAccountType?: CustomerAccountType;
}
