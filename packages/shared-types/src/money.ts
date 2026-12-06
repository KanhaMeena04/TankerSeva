/**
 * Integer minor currency units (e.g., paise for INR: 100 paise = 1 INR).
 * Avoids IEEE-754 floating-point drift across ledgers, commissions, and settlements.
 */
export type MinorCurrencyAmount = number;

export function toMinorUnits(majorAmount: number): MinorCurrencyAmount {
  return Math.round(majorAmount * 100);
}

export function fromMinorUnits(minorAmount: MinorCurrencyAmount): number {
  return Math.round(minorAmount) / 100;
}

export function calculatePercentageMinor(
  baseMinor: MinorCurrencyAmount,
  percent: number
): MinorCurrencyAmount {
  return Math.round((baseMinor * percent) / 100);
}

export function formatCurrencyMinor(
  minorAmount: MinorCurrencyAmount,
  currency = 'INR',
  locale = 'en-IN'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fromMinorUnits(minorAmount));
}
