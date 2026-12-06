import { env } from '../../config/env.js';
import { SystemSettingModel } from './systemSetting.model.js';

export interface PlatformBusinessConfig {
  instantAdvancePercent: number;
  scheduledAdvancePercent: number;
  platformFeePercent: number;
  supplierCommissionPercent: number;
  taxPercent: number;
  supplierResponseTimeoutSeconds: number;
  scheduledVisibilityMinutes: number;
  autoApproveNonDrinkingSuppliers: boolean;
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
        'autoApproveNonDrinkingSuppliers',
      ],
    },
  }).lean();

  const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));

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
    autoApproveNonDrinkingSuppliers: Boolean(map.get('autoApproveNonDrinkingSuppliers') ?? false),
  };
}
