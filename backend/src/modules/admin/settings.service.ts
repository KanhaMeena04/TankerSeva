import { env } from '../../config/env.js';
import { decryptSensitiveField, encryptSensitiveField } from '../../utils/crypto.js';
import { SystemSettingModel } from './systemSetting.model.js';

export interface PlatformBusinessConfig {
  instantAdvancePercent: number;
  scheduledAdvancePercent: number;
  platformFeePercent: number;
  supplierCommissionPercent: number;
  taxPercent: number;
  supplierResponseTimeoutSeconds: number;
  scheduledVisibilityMinutes: number;
  autoApproveSuppliers: boolean;
  instantDeliveryWindows: string[];
  supportPhone: string;
  whatsappNumber: string;
  serviceHoursLabel: string;
  peakHourDefaultChargeMinor: number;
  peakHoursLabel: string;
  customerReferralReferrerRewardMinor: number;
  customerReferralWelcomeRewardMinor: number;
  customerReferralEnabled: boolean;
  customerReferralShareMessage: string;
  customerReferralPosterUrl: string;
  supplierReferralShareMessage: string;
  supplierReferralPosterUrl: string;
}

export const DEFAULT_INSTANT_DELIVERY_WINDOWS = [
  'ASAP (Within 30 - 45 mins)',
  'Deliver within 1 Hour',
  'Deliver within 2 Hours',
  'Deliver before 4:00 PM Today',
  'Deliver before 7:00 PM Today',
  'Deliver before 10:00 PM Today',
];

export interface RuntimeIntegrationConfig {
  paymentGatewayProvider: 'razorpay' | 'cashfree';
  cashfreeEnv: 'sandbox' | 'production';
  cashfreeAppId?: string;
  cashfreeSecretKey?: string;
  cashfreeWebhookSecret?: string;
  cashfreePayoutClientId?: string;
  cashfreePayoutClientSecret?: string;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  firebaseProjectId?: string;
  firebaseClientEmail?: string;
  firebasePrivateKey?: string;
  brevoApiKey?: string;
  brevoSenderEmail?: string;
  brevoSenderName: string;
  brevoSmsSender: string;
  storageProvider: 'local' | 's3' | 'imagekit';
  imagekitId?: string;
  imagekitPublicKey?: string;
  imagekitPrivateKey?: string;
  imagekitUrlEndpoint?: string;
  googleMapsApiKey?: string;
}

export const INTEGRATION_SECRET_KEYS = new Set([
  'razorpayKeySecret',
  'razorpayWebhookSecret',
  'cashfreeSecretKey',
  'cashfreeWebhookSecret',
  'cashfreePayoutClientSecret',
  'firebasePrivateKey',
  'brevoApiKey',
  'imagekitPrivateKey',
]);

function safeDecrypt(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val) return undefined;
  try {
    return decryptSensitiveField(val);
  } catch {
    return val;
  }
}

function maskSecret(val?: string): string {
  if (!val) return '';
  if (val.length <= 8) return '••••••••';
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

export async function getPlatformBusinessConfig(): Promise<PlatformBusinessConfig> {
  const rows = await SystemSettingModel.find({
    key: {
      $in: [
        'instantAdvancePercent',
        'scheduledAdvancePercent',
        'platformFeePercent',
        'supplierCommissionPercent',
        'taxPercent',
        'supplierResponseTimeoutSeconds',
        'scheduledVisibilityMinutes',
        'autoApproveSuppliers',
        'autoApproveNonDrinkingSuppliers',
        'instantDeliveryWindows',
        'supportPhone',
        'whatsappNumber',
        'serviceHoursLabel',
        'peakHourDefaultChargeMinor',
        'peakHoursLabel',
        'customerReferralReferrerRewardMinor',
        'customerReferralWelcomeRewardMinor',
        'customerReferralEnabled',
        'customerReferralShareMessage',
        'customerReferralPosterUrl',
        'supplierReferralShareMessage',
        'supplierReferralPosterUrl',
      ],
    },
  }).lean();

  const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));
  const rawWindows = map.get('instantDeliveryWindows');
  const instantDeliveryWindows =
    Array.isArray(rawWindows) && rawWindows.length > 0
      ? rawWindows.map((v) => String(v).trim()).filter(Boolean)
      : DEFAULT_INSTANT_DELIVERY_WINDOWS;

  return {
    instantAdvancePercent: Number(
      map.get('instantAdvancePercent') ?? env.DEFAULT_INSTANT_ADVANCE_PERCENT
    ),
    scheduledAdvancePercent: Number(
      map.get('scheduledAdvancePercent') ?? env.DEFAULT_SCHEDULED_ADVANCE_PERCENT
    ),
    platformFeePercent: Number(map.get('platformFeePercent') ?? env.DEFAULT_PLATFORM_FEE_PERCENT),
    supplierCommissionPercent: Number(
      map.get('supplierCommissionPercent') ?? env.DEFAULT_SUPPLIER_COMMISSION_PERCENT
    ),
    taxPercent: Number(map.get('taxPercent') ?? env.DEFAULT_TAX_PERCENT),
    supplierResponseTimeoutSeconds: Number(
      map.get('supplierResponseTimeoutSeconds') ?? env.DEFAULT_SUPPLIER_RESPONSE_TIMEOUT_SECONDS
    ),
    scheduledVisibilityMinutes: Number(
      map.get('scheduledVisibilityMinutes') ?? env.DEFAULT_SCHEDULED_VISIBILITY_MINUTES
    ),
    autoApproveSuppliers: Boolean(
      map.get('autoApproveSuppliers') ?? map.get('autoApproveNonDrinkingSuppliers') ?? false
    ),
    instantDeliveryWindows,
    supportPhone:
      typeof map.get('supportPhone') === 'string' && String(map.get('supportPhone')).trim()
        ? String(map.get('supportPhone')).trim()
        : '+91 1800-102-8265',
    whatsappNumber:
      typeof map.get('whatsappNumber') === 'string' && String(map.get('whatsappNumber')).trim()
        ? String(map.get('whatsappNumber')).trim()
        : '9118001028265',
    serviceHoursLabel:
      typeof map.get('serviceHoursLabel') === 'string' && String(map.get('serviceHoursLabel')).trim()
        ? String(map.get('serviceHoursLabel')).trim()
        : 'Deliveries 6 AM – 11 PM, 7 days a week',
    peakHourDefaultChargeMinor: Number(map.get('peakHourDefaultChargeMinor') ?? 0),
    peakHoursLabel:
      typeof map.get('peakHoursLabel') === 'string' && String(map.get('peakHoursLabel')).trim()
        ? String(map.get('peakHoursLabel')).trim()
        : 'Peak hours (7 AM – 10 AM & 6 PM – 9 PM)',
    customerReferralReferrerRewardMinor: Number(
      map.get('customerReferralReferrerRewardMinor') ?? 5000
    ),
    customerReferralWelcomeRewardMinor: Number(
      map.get('customerReferralWelcomeRewardMinor') ?? 5000
    ),
    customerReferralEnabled:
      map.get('customerReferralEnabled') === undefined
        ? true
        : Boolean(map.get('customerReferralEnabled')),
    customerReferralShareMessage:
      typeof map.get('customerReferralShareMessage') === 'string'
        ? String(map.get('customerReferralShareMessage'))
        : '',
    customerReferralPosterUrl:
      typeof map.get('customerReferralPosterUrl') === 'string'
        ? String(map.get('customerReferralPosterUrl'))
        : '',
    supplierReferralShareMessage:
      typeof map.get('supplierReferralShareMessage') === 'string'
        ? String(map.get('supplierReferralShareMessage'))
        : '',
    supplierReferralPosterUrl:
      typeof map.get('supplierReferralPosterUrl') === 'string'
        ? String(map.get('supplierReferralPosterUrl'))
        : '',
  };
}

export async function getIntegrationConfig(): Promise<RuntimeIntegrationConfig> {
  const keys = [
    'paymentGatewayProvider',
    'cashfreeEnv',
    'cashfreeAppId',
    'cashfreeSecretKey',
    'cashfreeWebhookSecret',
    'cashfreePayoutClientId',
    'cashfreePayoutClientSecret',
    'razorpayKeyId',
    'razorpayKeySecret',
    'razorpayWebhookSecret',
    'firebaseProjectId',
    'firebaseClientEmail',
    'firebasePrivateKey',
    'brevoApiKey',
    'brevoSenderEmail',
    'brevoSenderName',
    'brevoSmsSender',
    'storageProvider',
    'imagekitId',
    'imagekitPublicKey',
    'imagekitPrivateKey',
    'imagekitUrlEndpoint',
    'googleMapsApiKey',
  ];
  const rows = await SystemSettingModel.find({ key: { $in: keys } }).lean();
  const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));

  const str = (key: string, fallback?: string): string | undefined => {
    const v = map.get(key);
    return typeof v === 'string' && v.trim() ? v.trim() : fallback;
  };

  const sec = (key: string, fallback?: string): string | undefined => {
    const v = safeDecrypt(map.get(key));
    return v && v.trim() ? v.trim() : fallback;
  };

  return {
    paymentGatewayProvider:
      (str('paymentGatewayProvider', env.PAYMENT_GATEWAY_PROVIDER) as 'razorpay' | 'cashfree') ??
      'cashfree',
    cashfreeEnv: (str('cashfreeEnv', env.CASHFREE_ENV) as 'sandbox' | 'production') ?? 'production',
    cashfreeAppId: str('cashfreeAppId', env.CASHFREE_APP_ID),
    cashfreeSecretKey: sec('cashfreeSecretKey', env.CASHFREE_SECRET_KEY),
    cashfreeWebhookSecret: sec('cashfreeWebhookSecret', env.CASHFREE_WEBHOOK_SECRET),
    cashfreePayoutClientId: str('cashfreePayoutClientId', env.CASHFREE_PAYOUT_CLIENT_ID),
    cashfreePayoutClientSecret: sec('cashfreePayoutClientSecret', env.CASHFREE_PAYOUT_CLIENT_SECRET),
    razorpayKeyId: str('razorpayKeyId', env.RAZORPAY_KEY_ID) ?? env.RAZORPAY_KEY_ID,
    razorpayKeySecret:
      sec('razorpayKeySecret', env.RAZORPAY_KEY_SECRET) ?? env.RAZORPAY_KEY_SECRET,
    razorpayWebhookSecret:
      sec('razorpayWebhookSecret', env.RAZORPAY_WEBHOOK_SECRET) ?? env.RAZORPAY_WEBHOOK_SECRET,
    firebaseProjectId: str('firebaseProjectId', env.FIREBASE_PROJECT_ID),
    firebaseClientEmail: str('firebaseClientEmail', env.FIREBASE_CLIENT_EMAIL),
    firebasePrivateKey: sec('firebasePrivateKey', env.FIREBASE_PRIVATE_KEY),
    brevoApiKey: sec('brevoApiKey', env.BREVO_API_KEY),
    brevoSenderEmail: str('brevoSenderEmail', env.BREVO_SENDER_EMAIL),
    brevoSenderName: str('brevoSenderName', env.BREVO_SENDER_NAME) ?? 'TankerSeva',
    brevoSmsSender: str('brevoSmsSender', env.BREVO_SMS_SENDER) ?? 'TankerSeva',
    storageProvider:
      (str('storageProvider', env.STORAGE_PROVIDER) as 'local' | 's3' | 'imagekit') ?? 'local',
    imagekitId: str('imagekitId', env.IMAGEKIT_ID),
    imagekitPublicKey: str('imagekitPublicKey', env.IMAGEKIT_PUBLIC_KEY),
    imagekitPrivateKey: sec('imagekitPrivateKey', env.IMAGEKIT_PRIVATE_KEY),
    imagekitUrlEndpoint: str('imagekitUrlEndpoint', env.IMAGEKIT_URL_ENDPOINT),
    googleMapsApiKey: str('googleMapsApiKey', env.GOOGLE_MAPS_API_KEY),
  };
}

export interface InvoiceTemplateConfig {
  invoiceCompanyName: string;
  invoiceTagline: string;
  invoiceGstin: string;
  invoicePan: string;
  invoiceSupportEmail: string;
  invoiceSupportPhone: string;
  invoiceWebsite: string;
  invoiceAddress: string;
  invoicePrefix: string;
  invoiceSignatoryLabel: string;
  invoiceDeclaration: string;
  invoiceQrUrl: string;
  invoiceShowQr: boolean;
}

export async function getInvoiceConfig(): Promise<InvoiceTemplateConfig> {
  const keys = [
    'invoiceCompanyName',
    'invoiceTagline',
    'invoiceGstin',
    'invoicePan',
    'invoiceSupportEmail',
    'invoiceSupportPhone',
    'invoiceWebsite',
    'invoiceAddress',
    'invoicePrefix',
    'invoiceSignatoryLabel',
    'invoiceDeclaration',
    'invoiceQrUrl',
    'invoiceShowQr',
  ];
  const rows = await SystemSettingModel.find({ key: { $in: keys } }).lean();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const str = (key: string, fb: string) => {
    const v = map.get(key);
    return typeof v === 'string' && v.trim() ? v.trim() : fb;
  };
  const bool = (key: string, fb: boolean) => {
    const v = map.get(key);
    return typeof v === 'boolean' ? v : fb;
  };

  return {
    invoiceCompanyName: str('invoiceCompanyName', 'TankerSeva Water Supply Pvt. Ltd.'),
    invoiceTagline: str('invoiceTagline', 'Verified Water Tanker Marketplace'),
    invoiceGstin: str('invoiceGstin', ''),
    invoicePan: str('invoicePan', ''),
    invoiceSupportEmail: str('invoiceSupportEmail', 'support@tankerseva.in'),
    invoiceSupportPhone: str('invoiceSupportPhone', '+91 1800-120-8265'),
    invoiceWebsite: str('invoiceWebsite', 'tankerseva.com'),
    invoiceAddress: str('invoiceAddress', 'Indore, Madhya Pradesh, India'),
    invoicePrefix: str('invoicePrefix', 'INV-'),
    invoiceSignatoryLabel: str('invoiceSignatoryLabel', 'for TankerSeva'),
    invoiceDeclaration: str(
      'invoiceDeclaration',
      'We declare that this invoice shows the actual price of the water tanker services described and that all particulars are true and correct. Water delivery is verified via customer Gate PIN.'
    ),
    invoiceQrUrl: str(
      'invoiceQrUrl',
      'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.customer'
    ),
    invoiceShowQr: bool('invoiceShowQr', true),
  };
}

export interface BidAgreementTemplateConfig {
  agreementTitle: string;
  agreementSubtitle: string;
  agreementClause1: string;
  agreementClause2: string;
  agreementClause3: string;
  agreementClause4: string;
  agreementHindiNote: string;
}

export async function getBidAgreementConfig(): Promise<BidAgreementTemplateConfig> {
  const keys = [
    'agreementTitle',
    'agreementSubtitle',
    'agreementClause1',
    'agreementClause2',
    'agreementClause3',
    'agreementClause4',
    'agreementHindiNote',
  ];
  const rows = await SystemSettingModel.find({ key: { $in: keys } }).lean();
  const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));
  const str = (key: string, fb: string) => {
    const v = map.get(key);
    return typeof v === 'string' && v.trim() ? v.trim() : fb;
  };
  return {
    agreementTitle: str('agreementTitle', 'TankerSeva Partner Agreement'),
    agreementSubtitle: str(
      'agreementSubtitle',
      'B2B / Scheduled Water Tanker Supply Contract'
    ),
    agreementClause1: str(
      'agreementClause1',
      'Supplier guarantees clean, uncontaminated water matching the booked tanker capacity on every trip.'
    ),
    agreementClause2: str(
      'agreementClause2',
      'Tanker must arrive within the assigned slot with live GPS tracking enabled and Gate PIN verification at delivery.'
    ),
    agreementClause3: str(
      'agreementClause3',
      'Payouts are settled as per TankerSeva B2B settlement cycles to the partner verified bank account after delivery confirmation.'
    ),
    agreementClause4: str(
      'agreementClause4',
      'Repeated delays, unapproved cancellations, or quality disputes may result in bid cancellation or penalty under Admin review.'
    ),
    agreementHindiNote: str(
      'agreementHindiNote',
      'बोली (Bid) लगाने से पहले इस एग्रीमेंट की सभी शर्तों (समय पर डिलीवरी, सही पानी की गुणवत्ता, और गेट पिन वेरिफिकेशन) को पढ़ना और सहमत होना अनिवार्य है।'
    ),
  };
}

export async function getAdminSettingsOverview(): Promise<Record<string, unknown>> {
  const [business, integrations, invoice, agreement] = await Promise.all([
    getPlatformBusinessConfig(),
    getIntegrationConfig(),
    getInvoiceConfig(),
    getBidAgreementConfig(),
  ]);

  return {
    ...business,
    ...invoice,
    ...agreement,
    paymentGatewayProvider: integrations.paymentGatewayProvider,
    cashfreeEnv: integrations.cashfreeEnv,
    cashfreeAppId: integrations.cashfreeAppId ?? '',
    cashfreeSecretKeyMasked: maskSecret(integrations.cashfreeSecretKey),
    cashfreeWebhookSecretMasked: maskSecret(integrations.cashfreeWebhookSecret),
    cashfreePayoutClientId: integrations.cashfreePayoutClientId ?? '',
    cashfreePayoutClientSecretMasked: maskSecret(integrations.cashfreePayoutClientSecret),
    razorpayKeyId: integrations.razorpayKeyId,
    razorpayKeySecretMasked: maskSecret(integrations.razorpayKeySecret),
    razorpayWebhookSecretMasked: maskSecret(integrations.razorpayWebhookSecret),
    firebaseProjectId: integrations.firebaseProjectId ?? '',
    firebaseClientEmail: integrations.firebaseClientEmail ?? '',
    firebasePrivateKeyMasked: maskSecret(integrations.firebasePrivateKey),
    brevoApiKeyMasked: maskSecret(integrations.brevoApiKey),
    brevoSenderEmail: integrations.brevoSenderEmail ?? '',
    brevoSenderName: integrations.brevoSenderName,
    brevoSmsSender: integrations.brevoSmsSender,
    storageProvider: integrations.storageProvider,
    imagekitId: integrations.imagekitId ?? '',
    imagekitPublicKey: integrations.imagekitPublicKey ?? '',
    imagekitPrivateKeyMasked: maskSecret(integrations.imagekitPrivateKey),
    imagekitUrlEndpoint: integrations.imagekitUrlEndpoint ?? '',
    googleMapsApiKey: integrations.googleMapsApiKey ?? '',
  };
}

export async function saveAdminSettings(
  payload: Record<string, unknown>,
  updatedBy: string
): Promise<Record<string, unknown>> {
  const redactedForAudit: Record<string, unknown> = {};

  for (const [key, rawValue] of Object.entries(payload)) {
    if (INTEGRATION_SECRET_KEYS.has(key)) {
      if (typeof rawValue !== 'string' || !rawValue.trim()) {
        // Keep existing secret untouched if admin left the secret input blank
        continue;
      }
      const encrypted = encryptSensitiveField(rawValue.trim());
      await SystemSettingModel.findOneAndUpdate(
        { key },
        { $set: { key, value: encrypted, updatedBy } },
        { upsert: true }
      );
      redactedForAudit[key] = '[ENCRYPTED_UPDATED]';
      continue;
    }

    await SystemSettingModel.findOneAndUpdate(
      { key },
      { $set: { key, value: rawValue, updatedBy } },
      { upsert: true }
    );
    redactedForAudit[key] = rawValue;
  }

  return redactedForAudit;
}
