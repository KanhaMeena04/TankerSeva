import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

export type BankAccountType = 'SAVINGS' | 'CURRENT';

export interface SavedBankAccount {
  holderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  accountType: BankAccountType;
  verifiedAt: string;
}

export interface LocalWithdrawalRequest {
  id: string;
  amountMinor: number;
  bankName: string;
  accountLast4: string;
  status: 'PENDING_API';
  createdAt: string;
}

const STORAGE_KEY = 'tankerseva_supplier_wallet_local_v1';

interface PersistedWalletLocal {
  bankAccount: SavedBankAccount | null;
  withdrawalRequests: LocalWithdrawalRequest[];
}

async function readStorage(): Promise<PersistedWalletLocal | null> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      const storage = (globalThis as { localStorage?: { getItem?: (k: string) => string | null } }).localStorage;
      raw = storage?.getItem?.(STORAGE_KEY) ?? null;
    } else {
      raw = await SecureStore.getItemAsync(STORAGE_KEY);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWalletLocal>;
    return {
      bankAccount: parsed.bankAccount ?? null,
      withdrawalRequests: Array.isArray(parsed.withdrawalRequests) ? parsed.withdrawalRequests : [],
    };
  } catch {
    return null;
  }
}

async function writeStorage(data: PersistedWalletLocal): Promise<void> {
  try {
    const serialized = JSON.stringify(data);
    if (Platform.OS === 'web') {
      const storage = (globalThis as { localStorage?: { setItem?: (k: string, v: string) => void } }).localStorage;
      storage?.setItem?.(STORAGE_KEY, serialized);
    } else {
      await SecureStore.setItemAsync(STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
}

export function maskAccountNumber(accountNumber: string): string {
  const digits = accountNumber.replace(/\s+/g, '');
  if (digits.length <= 4) return digits;
  const last4 = digits.slice(-4);
  if (digits.length <= 8) return `${'X'.repeat(digits.length - 4)}${last4}`;
  return `${digits.slice(0, 4)}${'X'.repeat(Math.max(4, digits.length - 8))}${last4}`;
}

interface WalletLocalState extends PersistedWalletLocal {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  saveBankAccount: (account: SavedBankAccount) => Promise<void>;
  addWithdrawalRequest: (amountMinor: number, bank: SavedBankAccount) => Promise<LocalWithdrawalRequest>;
}

export const useWalletLocalStore = create<WalletLocalState>((set, get) => ({
  bankAccount: null,
  withdrawalRequests: [],
  hydrated: false,

  hydrate: async () => {
    const saved = await readStorage();
    set({
      bankAccount: saved?.bankAccount ?? null,
      withdrawalRequests: saved?.withdrawalRequests ?? [],
      hydrated: true,
    });
  },

  saveBankAccount: async (account) => {
    const next: PersistedWalletLocal = {
      bankAccount: account,
      withdrawalRequests: get().withdrawalRequests,
    };
    set(next);
    await writeStorage(next);
  },

  addWithdrawalRequest: async (amountMinor, bank) => {
    const req: LocalWithdrawalRequest = {
      id: `WR-${Date.now().toString(36).toUpperCase()}`,
      amountMinor,
      bankName: bank.bankName,
      accountLast4: bank.accountNumber.replace(/\s+/g, '').slice(-4),
      status: 'PENDING_API',
      createdAt: new Date().toISOString(),
    };
    const next: PersistedWalletLocal = {
      bankAccount: get().bankAccount,
      withdrawalRequests: [req, ...get().withdrawalRequests],
    };
    set(next);
    await writeStorage(next);
    return req;
  },
}));
