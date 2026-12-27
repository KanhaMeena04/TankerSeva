import type {
  AuditLogDTO,
  AuthTokens,
  BookingDTO,
  BookingItemDTO,
  CityDTO,
  DriverDTO,
  NotificationDTO,
  PaginatedResponse,
  PaymentTransactionDTO,
  PriceBreakdownDTO,
  PublicPricingCatalogDTO,
  SavedAddressDTO,
  ServiceZoneDTO,
  SettlementDTO,
  SocietyPlanRequestDTO,
  SocietyProgramConfigDTO,
  SubscriptionPlanDTO,
  SupplierProfileDTO,
  SupplierSubscriptionDTO,
  SupportTicketDTO,
  TankerDTO,
  TrackingPointDTO,
  UserDTO,
  WalletAccountDTO,
  WalletTransactionDTO,
} from '@tankerseva/shared-types';
import { HttpClient } from './http.js';

export * from './http.js';

export function createTankerSevaApi(client: HttpClient) {
  return {
    auth: {
      requestOtp: (body: { mobile: string; purpose?: string; role?: string }) =>
        client.post<{ expiresInSeconds: number; devOtp?: string }>('/auth/request-otp', body),
      verifyOtp: (body: {
        mobile: string;
        otp: string;
        role?: string;
        name?: string;
        language?: string;
      }) => client.post<{ user: UserDTO; tokens: AuthTokens }>('/auth/verify-otp', body),
      passwordLogin: (body: { identifier: string; password: string }) =>
        client.post<{ user: UserDTO; tokens: AuthTokens }>('/auth/login', body),
      pinLogin: (body: { mobile: string; pin: string; role?: string }) =>
        client.post<{ user: UserDTO; tokens: AuthTokens }>('/auth/pin-login', body),
      resetPinWithOtp: (body: { mobile: string; otp: string; role: string; newPin: string }) =>
        client.post<{ user: UserDTO; tokens: AuthTokens }>('/auth/reset-pin-otp', body),
      supplierRegister: (body: { name: string; mobile: string; pin: string; email?: string }) =>
        client.post<{ user: UserDTO; tokens: AuthTokens }>('/auth/supplier-register', body),
      checkMobile: (body: { mobile: string; role: string }) =>
        client.post<{ registered: boolean }>('/auth/check-mobile', body),
      me: () => client.get<{ user: UserDTO }>('/auth/me'),
      logout: (refreshToken?: string) => client.post<{ loggedOut: boolean }>('/auth/logout', { refreshToken }),
      changePassword: (body: { currentPassword?: string; newPassword: string }) =>
        client.post<{ updated: boolean }>('/auth/change-password', body),
    },
    cities: {
      listPublic: () => client.get<CityDTO[]>('/cities'),
      listZones: (cityId: string) => client.get<ServiceZoneDTO[]>(`/cities/${cityId}/zones`),
      getSlots: (cityId: string, date: string, zoneId?: string) =>
        client.get<
          Array<{
            code: string;
            label: string;
            startHour: number;
            endHour: number;
            remainingCapacity: number;
            available: boolean;
          }>
        >(`/scheduling/cities/${cityId}/slots`, { date, zoneId }),
    },
    customers: {
      getProfile: () =>
        client.get<{ user: UserDTO; addresses: SavedAddressDTO[]; fixedDeliveryPin?: string }>(
          '/customers/profile'
        ),
      regeneratePin: () => client.post<{ fixedDeliveryPin: string }>('/customers/regenerate-pin'),
      updateProfile: (body: { name?: string; email?: string; language?: 'en' | 'hi' }) =>
        client.patch<UserDTO>('/customers/profile', body),
      listAddresses: () => client.get<SavedAddressDTO[]>('/customers/addresses'),
      addAddress: (body: Omit<SavedAddressDTO, 'id'>) =>
        client.post<SavedAddressDTO>('/customers/addresses', body),
      updateAddress: (addressId: string, body: Partial<Omit<SavedAddressDTO, 'id'>>) =>
        client.patch<SavedAddressDTO>(`/customers/addresses/${addressId}`, body),
      setDefaultAddress: (addressId: string) =>
        client.patch<{ id: string; isDefault: boolean }>(`/customers/addresses/${addressId}/default`),
      deleteAddress: (addressId: string) =>
        client.delete<{ deleted: boolean }>(`/customers/addresses/${addressId}`),
      requestDeletion: (reason?: string) =>
        client.post<{ requested: boolean }>('/customers/account-deletion', { reason }),
    },
    pricing: {
      getCatalog: (query?: { cityId?: string; zoneId?: string }) =>
        client.get<PublicPricingCatalogDTO>('/pricing/catalog', query),
      calculateQuote: (body: {
        cityId: string;
        zoneId?: string;
        bookingType: 'INSTANT' | 'SCHEDULED';
        waterCategory?: 'STANDARD' | 'DRINKING' | 'NON_DRINKING' | 'BOTH';
        items: Array<{
          waterCategory?: 'STANDARD' | 'DRINKING' | 'NON_DRINKING';
          capacityLiters: number;
          variant?: 'FULL' | 'HALF';
          quantity?: number;
        }>;
        deliveryLocation: { type: 'Point'; coordinates: [number, number] };
        scheduledDate?: string;
        scheduledSlotCode?: string;
        couponCode?: string;
      }) =>
        client.post<{
          items: Array<{
            waterCategory: string;
            capacityLiters: number;
            variant?: 'FULL' | 'HALF';
            breakdown: PriceBreakdownDTO;
          }>;
          totalMinor: number;
          advanceAmountMinor: number;
          remainingAmountMinor: number;
          discountMinor?: number;
        }>('/pricing/quote', body),
    },
    bookings: {
      create: (body: unknown, idempotencyKey?: string) =>
        client.post<BookingDTO>(
          '/bookings',
          body,
          idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
        ),
      listMine: (query?: { page?: number; limit?: number; status?: string; bookingType?: string }) =>
        client.get<PaginatedResponse<BookingDTO>>('/bookings', query),
      getById: (bookingId: string) => client.get<BookingDTO>(`/bookings/${bookingId}`),
      cancel: (bookingId: string, body: { reason: string; bookingItemId?: string }) =>
        client.post<BookingDTO>(`/bookings/${bookingId}/cancel`, body),
      getTracking: (bookingId: string) =>
        client.get<{ items: Array<{ item: BookingItemDTO; latestPoint?: TrackingPointDTO; history: TrackingPointDTO[] }> }>(
          `/tracking/${bookingId}`
        ),
      submitReview: (body: { bookingId: string; bookingItemId: string; rating: number; comment?: string }) =>
        client.post<{ id: string }>('/reviews', body),
    },
    payments: {
      createOrder: (
        body: { bookingId: string; purpose: 'ADVANCE' | 'BALANCE'; bookingItemId?: string },
        idempotencyKey: string
      ) =>
        client.post<{
          transaction: PaymentTransactionDTO;
          gatewayOrder: {
            orderId: string;
            amountMinor: number;
            currency: string;
            keyId: string;
            provider: string;
            paymentSessionId?: string;
            cashfreeEnv?: 'sandbox' | 'production';
          };
        }>('/payments/create-order', body, { 'Idempotency-Key': idempotencyKey }),
      verifyOrder: (body: {
        transactionId: string;
        gatewayOrderId: string;
        gatewayPaymentId: string;
        gatewaySignature: string;
      }) => client.post<{ verified: boolean; transaction: PaymentTransactionDTO }>('/payments/verify', body),
      verifyCashfree: (transactionId: string) =>
        client.post<{ verified: boolean; transaction: PaymentTransactionDTO }>(
          '/payments/cashfree/verify',
          { transactionId }
        ),
      sandboxComplete: (transactionId: string) =>
        client.post<{ verified: boolean; transaction: PaymentTransactionDTO }>(
          '/payments/sandbox-complete',
          { transactionId }
        ),
      listMine: () => client.get<PaymentTransactionDTO[]>('/payments/my'),
    },
    suppliers: {
      register: (body: unknown) => client.post<SupplierProfileDTO>('/suppliers/register', body),
      getDashboard: () =>
        client.get<{
          profile: SupplierProfileDTO;
          metrics: {
            todayBookings: number;
            newRequests: number;
            acceptedBookings: number;
            scheduledBookings: number;
            activeTrips: number;
            completedBookings: number;
            totalEarningsMinor: number;
          };
          wallet: WalletAccountDTO;
          subscription?: SupplierSubscriptionDTO;
        }>('/suppliers/dashboard'),
      updateAvailability: (availability: string) =>
        client.patch<SupplierProfileDTO>('/suppliers/availability', { availability }),
      updateBankDetails: (body: {
        accountHolderName: string;
        bankName: string;
        accountNumber: string;
        ifscCode: string;
        upiId?: string;
      }) =>
        client.patch<{
          bankDetails?: {
            accountHolderName: string;
            bankName: string;
            accountNumberMasked: string;
            ifscCode: string;
            upiId?: string;
          };
        }>('/suppliers/bank-details', body),
      rateCustomer: (bookingItemId: string, body: { rating: number; comment?: string }) =>
        client.post<{ id: string; rating: number; comment?: string }>(
          `/suppliers/bookings/${bookingItemId}/rate-customer`,
          body
        ),
      getReferralSummary: () =>
        client.get<{
          referralCode: string;
          referralCount: number;
          referralEarningsMinor: number;
          referrerRewardMinor: number;
          refereeRewardMinor: number;
          playStoreUrl: string;
          referrals: Array<{
            id: string;
            ownerName: string;
            businessName: string;
            verificationStatus: string;
            createdAt: string;
          }>;
        }>('/suppliers/referral-summary'),
      updateProfilePhoto: (photoUrl: string) =>
        client.patch<{ ownerPhotoUrl: string; profilePhotoUrl: string }>(
          '/suppliers/profile-photo',
          { photoUrl }
        ),
      updateProfile: (body: { ownerName?: string; businessName?: string }) =>
        client.patch<SupplierProfileDTO>('/suppliers/profile', body),
      getAgreementTemplate: () =>
        client.get<{
          agreementTitle: string;
          agreementSubtitle: string;
          agreementClause1: string;
          agreementClause2: string;
          agreementClause3: string;
          agreementClause4: string;
          agreementHindiNote: string;
        }>('/suppliers/agreement-template'),
      uploadDocument: (body: {
        documentType: string;
        documentNumber?: string;
        fileKey: string;
        tankerId?: string;
        driverId?: string;
      }) => client.post<unknown>('/suppliers/documents', body),
      listTankers: () => client.get<TankerDTO[]>('/tankers'),
      createTanker: (body: unknown) => client.post<TankerDTO>('/tankers', body),
      updateTankerStatus: (tankerId: string, status: string) =>
        client.patch<TankerDTO>(`/tankers/${tankerId}/status`, { status }),
      listDrivers: () => client.get<DriverDTO[]>('/drivers'),
      createDriver: (body: unknown) => client.post<DriverDTO>('/drivers', body),
      updateDriverPin: (driverId: string, pin: string) =>
        client.patch<{ updated: boolean }>(`/drivers/${driverId}/pin`, { pin }),
      deleteDriver: (driverId: string) =>
        client.delete<{ deleted: boolean }>(`/drivers/${driverId}`),
      listIncomingOffers: () => client.get<unknown[]>('/bookings/supplier/offers'),
      listSupplierBookings: (status?: string) =>
        client.get<BookingItemDTO[]>('/bookings/supplier/items', { status }),
      acceptOffer: (
        bookingItemId: string,
        body: { tankerId: string; driverId?: string; estimatedArrivalMinutes?: number }
      ) => client.post<BookingItemDTO>(`/bookings/items/${bookingItemId}/accept`, body),
      assignDriver: (bookingItemId: string, driverId: string) =>
        client.post<BookingItemDTO>(`/bookings/items/${bookingItemId}/assign-driver`, { driverId }),
      rejectOffer: (bookingItemId: string, reason: string) =>
        client.post<{ rejected: boolean }>(`/bookings/items/${bookingItemId}/reject`, { reason }),
      startTrip: (bookingItemId: string, estimatedArrivalMinutes?: number) =>
        client.post<BookingItemDTO>(`/deliveries/${bookingItemId}/start`, {
          estimatedArrivalMinutes,
        }),
      updateDeliveryStatus: (bookingItemId: string, status: 'APPROACHING' | 'ARRIVED') =>
        client.patch<BookingItemDTO>(`/deliveries/${bookingItemId}/status`, { status }),
      verifyDeliveryOtp: (
        bookingItemId: string,
        body: {
          otp: string;
          location: { type: 'Point'; coordinates: [number, number] };
          photoFileKey?: string;
          directCollection?: { method: 'DIRECT_CASH' | 'DIRECT_UPI'; amountMinor?: number; upiReference?: string };
        }
      ) => client.post<BookingItemDTO>(`/deliveries/${bookingItemId}/verify-otp`, body),
      recordDirectCollection: (body: {
        bookingItemId: string;
        method: 'DIRECT_CASH' | 'DIRECT_UPI';
        amountMinor: number;
        upiReference?: string;
      }) => client.post<{ recorded: boolean }>('/collections/direct', body),
      getWallet: () =>
        client.get<{ account: WalletAccountDTO; transactions: WalletTransactionDTO[] }>('/wallets/me'),
      listSettlements: () => client.get<SettlementDTO[]>('/settlements/me'),
      listSubscriptionPlans: () => client.get<SubscriptionPlanDTO[]>('/subscriptions/plans'),
      subscribe: (planId: string) =>
        client.post<{ subscription: SupplierSubscriptionDTO }>('/subscriptions/subscribe', { planId }),
    },
    driver: {
      getMyProfile: () =>
        client.get<{
          driver: {
            id: string;
            name: string;
            mobile: string;
            licenceNumber: string;
            photoUrl: string | null;
            aadhaarPhotoUrl: string | null;
            assignedTanker: { vehicleNumber?: string; capacityLiters?: number } | null;
          };
          owner: {
            ownerName: string;
            businessName: string;
            mobile: string;
          } | null;
        }>('/drivers/me/profile'),
      updateMyPhoto: (photoUrl: string) =>
        client.patch<{ photoUrl: string }>('/drivers/me/photo', { photoUrl }),
      listMyTrips: () => client.get<BookingItemDTO[]>('/drivers/me/trips'),
      sendLocation: (
        bookingItemId: string,
        body: { coordinates: [number, number]; heading?: number; speedKmh?: number }
      ) => client.post<{ recorded: boolean }>(`/tracking/${bookingItemId}/ping`, body),
    },
    notifications: {
      list: () => client.get<NotificationDTO[]>('/notifications'),
      markRead: (notificationId: string) =>
        client.patch<NotificationDTO>(`/notifications/${notificationId}/read`),
    },
    support: {
      createTicket: (body: { bookingId?: string; category: string; subject: string; description: string }) =>
        client.post<SupportTicketDTO>('/support/tickets', body),
      listMyTickets: () => client.get<SupportTicketDTO[]>('/support/tickets/me'),
    },
    cms: {
      listPublic: (type?: string) => client.get<Array<{ id: string; type: string; slug: string; title: string; subtitle?: string; body: string; imageUrl?: string }>>('/cms', { type }),
      listPublicCoupons: () => client.get<Array<{ id: string; code: string; title: string; description?: string; discountType: string; discountValue: number; minOrderMinor: number }>>('/coupons'),
    },
    societies: {
      getProgram: (cityId?: string) =>
        client.get<SocietyProgramConfigDTO>('/societies/program', cityId ? { cityId } : undefined),
      createRequest: (body: {
        cityId: string;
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
        estimatedMonthlyMinor: number;
        notes?: string;
      }) => client.post<SocietyPlanRequestDTO>('/societies/requests', body),
      listMine: () => client.get<SocietyPlanRequestDTO[]>('/societies/requests/me'),
    },
    admin: {
      getDashboard: (query?: { cityId?: string; zoneId?: string; bookingType?: string; waterCategory?: string }) =>
        client.get<{
          kpis: Record<string, number>;
          cityBreakdown: Array<{ cityId: string; cityName: string; bookings: number; gbvMinor: number }>;
        }>('/admin/dashboard', query),
      listCities: () => client.get<CityDTO[]>('/admin/cities'),
      createCity: (body: unknown) => client.post<CityDTO>('/admin/cities', body),
      updateCity: (cityId: string, body: unknown) => client.patch<CityDTO>(`/admin/cities/${cityId}`, body),
      createZone: (body: unknown) => client.post<ServiceZoneDTO>('/admin/zones', body),
      listSuppliers: (query?: { page?: number; limit?: number; status?: string; cityId?: string }) =>
        client.get<PaginatedResponse<SupplierProfileDTO>>('/admin/suppliers', query),
      createSupplierManual: (body: unknown) => client.post<SupplierProfileDTO>('/admin/suppliers', body),
      verifySupplier: (supplierId: string, body: { verificationStatus: string; notes?: string }) =>
        client.post<SupplierProfileDTO>(`/admin/suppliers/${supplierId}/verify`, body),
      listBookings: (query?: { page?: number; limit?: number; status?: string; cityId?: string; bookingType?: string }) =>
        client.get<PaginatedResponse<BookingDTO>>('/admin/bookings', query),
      manualAllocate: (bookingItemId: string, body: { supplierId: string; tankerId: string; driverId?: string }) =>
        client.post<BookingItemDTO>(`/allocations/manual/${bookingItemId}`, body),
      autoAllocate: (bookingItemId: string) =>
        client.post<{ assigned: boolean }>(`/allocations/auto/${bookingItemId}`),
      listCustomers: (query?: { page?: number; limit?: number; search?: string }) =>
        client.get<PaginatedResponse<UserDTO>>('/admin/customers', query),
      toggleCustomerBlock: (userId: string, isBlocked: boolean) =>
        client.patch<UserDTO>(`/admin/customers/${userId}/block`, { isBlocked }),
      listPricingRules: (cityId?: string) => client.get<unknown[]>('/pricing/rules', { cityId }),
      createPricingRule: (body: unknown) => client.post<unknown>('/pricing/rules', body),
      updatePricingRule: (ruleId: string, body: unknown) => client.patch<unknown>(`/pricing/rules/${ruleId}`, body),
      deletePricingRule: (ruleId: string) => client.delete<{ deleted: boolean }>(`/pricing/rules/${ruleId}`),
      listCms: () => client.get<Array<Record<string, unknown>>>('/admin/cms'),
      saveCms: (body: unknown) => client.post<Record<string, unknown>>('/admin/cms', body),
      updateCms: (cmsId: string, body: unknown) => client.patch<Record<string, unknown>>(`/admin/cms/${cmsId}`, body),
      deleteCms: (cmsId: string) => client.delete<{ deleted: boolean }>(`/admin/cms/${cmsId}`),
      listCoupons: () => client.get<Array<Record<string, unknown>>>('/admin/coupons'),
      createCoupon: (body: unknown) => client.post<Record<string, unknown>>('/admin/coupons', body),
      updateCoupon: (couponId: string, body: unknown) => client.patch<Record<string, unknown>>(`/admin/coupons/${couponId}`, body),
      getCitySlotConfig: (cityId: string) => client.get<Record<string, unknown> | null>(`/admin/slots/${cityId}`),
      saveCitySlotConfig: (body: unknown) => client.put<Record<string, unknown>>('/scheduling/config', body),
      listAdminUsers: () => client.get<UserDTO[]>('/admin/users'),
      createAdminUser: (body: unknown) => client.post<UserDTO>('/admin/users', body),
      updateAdminUser: (userId: string, body: unknown) => client.patch<UserDTO>(`/admin/users/${userId}`, body),
      listSupplierDocuments: (supplierId: string) => client.get<Array<Record<string, unknown>>>(`/admin/suppliers/${supplierId}/documents`),
      verifyDocument: (docId: string, body: { status: string; rejectionReason?: string }) =>
        client.patch<Record<string, unknown>>(`/admin/documents/${docId}/verify`, body),
      adjustWallet: (supplierId: string, body: { direction: 'CREDIT' | 'DEBIT'; amountMinor: number; description: string }) =>
        client.post<Record<string, unknown>>(`/admin/wallets/${supplierId}/adjust`, body),
      listPayments: () => client.get<PaymentTransactionDTO[]>('/admin/payments'),
      initiateRefund: (body: { bookingId: string; amountMinor: number; reason: string }) =>
        client.post<Record<string, unknown>>('/refunds', body),
      listSubscriptionPlans: () => client.get<SubscriptionPlanDTO[]>('/subscriptions/plans'),
      createSubscriptionPlan: (body: unknown) => client.post<SubscriptionPlanDTO>('/subscriptions/plans', body),
      listSettlements: () => client.get<SettlementDTO[]>('/settlements'),
      listCashCollections: () => client.get<Array<Record<string, unknown>>>('/admin/cash-collections'),
      reconcileCashCollection: (collectionId: string, reconciliationStatus: 'RECONCILED' | 'DISPUTED') =>
        client.patch<Record<string, unknown>>(`/admin/cash-collections/${collectionId}/reconcile`, {
          reconciliationStatus,
        }),
      runDailySettlement: () => client.post<{ batchesCreated: number }>('/settlements/run-daily'),
      processSettlementPayout: (settlementId: string, payoutReference: string) =>
        client.post<SettlementDTO>(`/settlements/${settlementId}/payout`, { payoutReference }),
      listTickets: () => client.get<SupportTicketDTO[]>('/support/tickets'),
      resolveTicket: (ticketId: string, body: { status: string; resolutionNotes: string }) =>
        client.patch<SupportTicketDTO>(`/support/tickets/${ticketId}`, body),
      listAuditLogs: (query?: { page?: number; limit?: number }) =>
        client.get<PaginatedResponse<AuditLogDTO>>('/admin/audit-logs', query),
      getSettings: () => client.get<Record<string, unknown>>('/admin/settings'),
      updateSettings: (body: Record<string, unknown>) => client.patch<Record<string, unknown>>('/admin/settings', body),
      listSocietyPlans: (status?: string) =>
        client.get<SocietyPlanRequestDTO[]>('/admin/society-plans', status ? { status } : undefined),
      reviewSocietyPlan: (
        requestId: string,
        body: { status: 'APPROVED' | 'REJECTED'; adminReviewNotes?: string }
      ) => client.patch<SocietyPlanRequestDTO>(`/admin/society-plans/${requestId}/review`, body),
      getSocietyProgram: () => client.get<SocietyProgramConfigDTO>('/admin/societies/program'),
      updateSocietyProgram: (body: Partial<SocietyProgramConfigDTO>) =>
        client.put<SocietyProgramConfigDTO>('/admin/societies/program', body),
    },
  };
}
