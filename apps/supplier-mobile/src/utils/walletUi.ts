import type { SettlementDTO, WalletTransactionDTO } from '@tankerseva/shared-types';
import type { LocalWithdrawalRequest } from '../store/walletLocalStore';

export type WalletPeriodKey = 'THIS_MONTH' | 'THIS_WEEK' | 'TODAY' | 'CUSTOM' | 'ALL_TIME';
export type TxTabKey = 'EARNINGS' | 'WITHDRAWALS' | 'REQUESTS';

export const WALLET_PERIOD_OPTIONS: Array<{ key: WalletPeriodKey; label: string }> = [
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'THIS_WEEK', label: 'This Week' },
  { key: 'TODAY', label: 'Today' },
  { key: 'CUSTOM', label: 'Custom Date' },
  { key: 'ALL_TIME', label: 'All Time' },
];

export interface UnifiedWalletEntry {
  id: string;
  tab: TxTabKey;
  kind: 'BOOKING' | 'CASH' | 'WITHDRAWAL' | 'REQUEST' | 'ADJUSTMENT';
  title: string;
  subtitle: string;
  amountMinor: number;
  sign: '+' | '-' | '';
  dateIso: string;
  reference: string;
  statusLabel?: string;
}

export function formatInr(minorAmount: number | undefined | null): string {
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

export function formatTxDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart.toUpperCase()}`;
}

export function inWalletPeriod(
  iso: string | undefined,
  period: WalletPeriodKey,
  customDateIso?: string
): boolean {
  if (period === 'ALL_TIME') return true;
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  if (period === 'CUSTOM' && customDateIso) {
    const [y, m, day] = customDateIso.split('-').map(Number);
    return d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day;
  }
  const now = new Date();
  if (period === 'TODAY') {
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }
  if (period === 'THIS_WEEK') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const day = start.getDay();
    start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
    return d >= start;
  }
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

export function buildUnifiedWalletEntries(
  transactions: WalletTransactionDTO[],
  settlements: SettlementDTO[],
  localRequests: LocalWithdrawalRequest[]
): UnifiedWalletEntry[] {
  const entries: UnifiedWalletEntry[] = [];

  for (const tx of transactions) {
    const typeUpper = (tx.transactionType || '').toUpperCase();
    const isCash = typeUpper.includes('CASH') || typeUpper.includes('DIRECT');
    const isPayout = typeUpper.includes('SETTLEMENT') || typeUpper.includes('PAYOUT') || typeUpper.includes('WITHDRAW');
    const isDebit = tx.direction === 'DEBIT';

    if (isPayout || isDebit) {
      entries.push({
        id: `tx-${tx.id}`,
        tab: 'WITHDRAWALS',
        kind: 'WITHDRAWAL',
        title: typeUpper.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        subtitle: tx.description || tx.referenceId || 'Wallet debit',
        amountMinor: tx.amountMinor,
        sign: '-',
        dateIso: tx.createdAt,
        reference: tx.referenceId || tx.id,
        statusLabel: tx.settlementStatus !== 'N/A' ? tx.settlementStatus : undefined,
      });
    } else {
      entries.push({
        id: `tx-${tx.id}`,
        tab: 'EARNINGS',
        kind: isCash ? 'CASH' : 'BOOKING',
        title: isCash
          ? 'Cash in Hand Added'
          : typeUpper.includes('EARNING') || typeUpper.includes('BOOKING')
            ? 'Booking Earnings'
            : typeUpper.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        subtitle: tx.description || tx.referenceId || 'Trip earning credited',
        amountMinor: tx.amountMinor,
        sign: '+',
        dateIso: tx.createdAt,
        reference: tx.referenceId || tx.id,
        statusLabel: tx.settlementStatus !== 'N/A' ? tx.settlementStatus : undefined,
      });
    }
  }

  for (const s of settlements) {
    const isPaid = s.status === 'PAID';
    entries.push({
      id: `set-${s.id || s.batchCode}`,
      tab: isPaid ? 'WITHDRAWALS' : 'REQUESTS',
      kind: isPaid ? 'WITHDRAWAL' : 'REQUEST',
      title: isPaid ? 'Settlement Payout' : 'Settlement Batch',
      subtitle: isPaid
        ? s.payoutReference
          ? `Ref: ${s.payoutReference}`
          : s.batchCode
        : `${s.batchCode} · ${s.status.replace(/_/g, ' ')}`,
      amountMinor: s.netPayableMinor,
      sign: isPaid ? '-' : '',
      dateIso: s.processedAt || s.periodEnd || s.periodStart,
      reference: s.batchCode,
      statusLabel: s.status,
    });
  }

  for (const req of localRequests) {
    entries.push({
      id: `lr-${req.id}`,
      tab: 'REQUESTS',
      kind: 'REQUEST',
      title: 'Withdrawal Request',
      subtitle: `To ${req.bankName} ****${req.accountLast4} · Queued`,
      amountMinor: req.amountMinor,
      sign: '',
      dateIso: req.createdAt,
      reference: req.id,
      statusLabel: 'Pending Sync',
    });
  }

  return entries.sort((a, b) => {
    const ta = new Date(a.dateIso).getTime() || 0;
    const tb = new Date(b.dateIso).getTime() || 0;
    return tb - ta;
  });
}
