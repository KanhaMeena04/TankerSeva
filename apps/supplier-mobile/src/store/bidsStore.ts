import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { supplierHttpClient } from '../services/api';

export type OpportunityKind = 'CONTRACT' | 'SCHEDULED';
export type ContractCategory = 'SOCIETY' | 'HOSPITAL' | 'INDUSTRY' | 'EVENT' | 'OTHER';
export type BidStatus = 'PENDING' | 'WON' | 'LOST';

export interface OpportunityRecord {
  id: string;
  contractNumber: string;
  kind: OpportunityKind;
  category: ContractCategory;
  title: string;
  location: string;
  periodLabel: string;
  durationMonths: number;
  tankersPerDay: number;
  capacityLiters: number;
  deliveryTimeLabel: string;
  expectedRateMinor: number; // per tanker
  estimatedMonthlyMinor: number;
  timeBucket?: 'TODAY' | 'TOMORROW' | 'THIS_WEEK';
  alreadyBid?: boolean;
  myBidStatus?: string;
  isLiveApi: boolean;
}

export interface SubmittedBid {
  id: string;
  opportunityId: string;
  opportunityTitle: string;
  location: string;
  kind: OpportunityKind;
  category: ContractCategory;
  contractNumber: string;
  periodLabel: string;
  durationMonths: number;
  tankersPerDay: number;
  capacityLiters: number;
  deliveryTimeLabel: string;
  proposedRateMinor: number;
  estimatedTotalMinor: number;
  tankerAvailability: string;
  deliveryCommitment: string;
  message: string;
  status: BidStatus;
  placedAt: string;
  syncedToApi: boolean;
}

export const PREVIEW_OPPORTUNITIES: OpportunityRecord[] = [
  {
    id: 'preview-ctr-01',
    contractNumber: 'CTR-20261216-001',
    kind: 'CONTRACT',
    category: 'SOCIETY',
    title: 'Indore Smart Society',
    location: 'Indore, MP',
    periodLabel: 'Jan 2027 – Dec 2027 (12 Months)',
    durationMonths: 12,
    tankersPerDay: 5,
    capacityLiters: 12000,
    deliveryTimeLabel: '7:00 AM – 11:00 AM',
    expectedRateMinor: 750000,
    estimatedMonthlyMinor: 15000000,
    isLiveApi: false,
  },
  {
    id: 'preview-ctr-02',
    contractNumber: 'CTR-20261215-002',
    kind: 'CONTRACT',
    category: 'HOSPITAL',
    title: 'Mangalya Hospital',
    location: 'Indore, MP',
    periodLabel: 'Dec 2026 – Nov 2027 (12 Months)',
    durationMonths: 12,
    tankersPerDay: 3,
    capacityLiters: 10000,
    deliveryTimeLabel: '6:00 AM – 10:00 AM',
    expectedRateMinor: 650000,
    estimatedMonthlyMinor: 5850000,
    isLiveApi: false,
  },
  {
    id: 'preview-ctr-03',
    contractNumber: 'CTR-20261212-003',
    kind: 'CONTRACT',
    category: 'INDUSTRY',
    title: 'Tech Park Campus',
    location: 'Super Corridor, Indore',
    periodLabel: 'Jan 2027 – Jun 2027 (6 Months)',
    durationMonths: 6,
    tankersPerDay: 4,
    capacityLiters: 12000,
    deliveryTimeLabel: '8:00 AM – 2:00 PM',
    expectedRateMinor: 700000,
    estimatedMonthlyMinor: 14000000,
    isLiveApi: false,
  },
  {
    id: 'preview-sch-01',
    contractNumber: 'SCH-20261219-001',
    kind: 'SCHEDULED',
    category: 'SOCIETY',
    title: 'One-time Tanker Supply',
    location: 'Vijay Nagar, Indore',
    periodLabel: 'Today, 11:30 AM',
    durationMonths: 1,
    tankersPerDay: 1,
    capacityLiters: 12000,
    deliveryTimeLabel: '11:30 AM – 1:00 PM',
    expectedRateMinor: 144000,
    estimatedMonthlyMinor: 144000,
    timeBucket: 'TODAY',
    isLiveApi: false,
  },
  {
    id: 'preview-sch-02',
    contractNumber: 'SCH-20261220-002',
    kind: 'SCHEDULED',
    category: 'EVENT',
    title: 'Event Water Supply',
    location: 'Bicholi Mardana, Indore',
    periodLabel: 'Tomorrow, 7:00 AM',
    durationMonths: 1,
    tankersPerDay: 2,
    capacityLiters: 10000,
    deliveryTimeLabel: '7:00 AM – 9:00 AM',
    expectedRateMinor: 140000,
    estimatedMonthlyMinor: 280000,
    timeBucket: 'TOMORROW',
    isLiveApi: false,
  },
];

export async function fetchSupplierOpportunities(): Promise<{
  items: OpportunityRecord[];
  usingPreview: boolean;
}> {
  try {
    const [b2bRes, schRes] = await Promise.allSettled([
      supplierHttpClient.get<Array<Record<string, unknown>>>('/b2b/supplier/opportunities'),
      supplierHttpClient.get<Array<Record<string, unknown>>>(
        '/bookings/supplier/scheduled-opportunities'
      ),
    ]);

    const b2bRows =
      b2bRes.status === 'fulfilled' && Array.isArray(b2bRes.value?.data)
        ? b2bRes.value.data
        : [];
    const schRows =
      schRes.status === 'fulfilled' && Array.isArray(schRes.value?.data)
        ? schRes.value.data
        : [];

    if (b2bRows.length === 0 && schRows.length === 0) {
      return { items: [], usingPreview: false };
    }

    const mappedContracts: OpportunityRecord[] = b2bRows.map((row, idx) => {
      const id = String(row.id ?? row._id ?? `ctr-${idx}`);
      const contractNumber = String(row.contractNumber ?? `CTR-${id.slice(-6).toUpperCase()}`);
      const categoryRaw = String(row.businessCategory ?? 'SOCIETY').toUpperCase();
      const category: ContractCategory = categoryRaw.includes('HOSP')
        ? 'HOSPITAL'
        : categoryRaw.includes('IND') || categoryRaw.includes('FACT')
          ? 'INDUSTRY'
          : 'SOCIETY';
      const tankersPerDay = Number(row.dailyTankerCount ?? 2);
      const capacityLiters = Number(row.tankerCapacityLiters ?? 10000);
      const expectedRateMinor = Number(row.perTankerPriceMinor ?? 650000);
      const durationMonths = Number(row.contractDurationMonths ?? 12);
      const estimatedMonthlyMinor = Number(
        row.monthlyEstimateMinor ?? expectedRateMinor * tankersPerDay * 30
      );

      return {
        id,
        contractNumber,
        kind: 'CONTRACT',
        category,
        title: String(row.businessName ?? row.title ?? contractNumber),
        location: String(row.primaryLocation ?? row.location ?? 'City Area'),
        periodLabel: `${durationMonths} Months Contract`,
        durationMonths,
        tankersPerDay,
        capacityLiters,
        deliveryTimeLabel: String(row.deliveryScheduleLabel ?? 'Daily Morning Slot'),
        expectedRateMinor,
        estimatedMonthlyMinor,
        isLiveApi: true,
      };
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const mappedScheduled: OpportunityRecord[] = schRows.map((row, idx) => {
      const id = String(row.id ?? `sch-${idx}`);
      const bookingCode = String(row.bookingCode ?? `SCH-${id.slice(-6).toUpperCase()}`);
      const rawDate = row.scheduledDate ? String(row.scheduledDate) : '';
      const parsedDate = rawDate ? new Date(rawDate) : null;
      const scheduledDate =
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toLocaleDateString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })
          : rawDate;
      const slotLabel = String(row.scheduledSlotLabel ?? 'Flexible Slot');
      const tankersPerDay = Number(row.tankersCount ?? 1);
      const capacityLiters = Number(row.capacityLiters ?? 10000);
      const expectedRateMinor = Number(row.expectedRateMinor ?? 150000);

      return {
        id,
        contractNumber: bookingCode,
        kind: 'SCHEDULED',
        category: 'SOCIETY',
        title: `Scheduled Tanker (${bookingCode})`,
        location: String(row.location ?? 'City Area'),
        periodLabel: scheduledDate ? `${scheduledDate} · ${slotLabel}` : slotLabel,
        durationMonths: 1,
        tankersPerDay,
        capacityLiters,
        deliveryTimeLabel: slotLabel,
        expectedRateMinor,
        estimatedMonthlyMinor: expectedRateMinor * tankersPerDay,
        timeBucket: rawDate.slice(0, 10) === todayStr ? 'TODAY' : 'THIS_WEEK',
        alreadyBid: Boolean(row.alreadyBid || row.myBid),
        myBidStatus: row.myBidStatus ? String(row.myBidStatus) : undefined,
        isLiveApi: true,
      };
    });

    return { items: [...mappedScheduled, ...mappedContracts], usingPreview: false };
  } catch {
    return { items: [], usingPreview: false };
  }
}

export async function submitBidApiIfLive(
  opportunity: OpportunityRecord,
  proposedRateMinor: number,
  notes: string
): Promise<boolean> {
  if (!opportunity.isLiveApi) return false;
  try {
    if (opportunity.kind === 'SCHEDULED') {
      await supplierHttpClient.post(
        `/bookings/supplier/scheduled-opportunities/${opportunity.id}/bid`,
        {
          proposedRateMinor,
          tankerCount: opportunity.tankersPerDay,
          notes: notes || undefined,
        }
      );
      return true;
    }
    await supplierHttpClient.post(`/b2b/supplier/opportunities/${opportunity.id}/bid`, {
      proposedRateMinor,
      notes: notes || undefined,
    });
    return true;
  } catch {
    return false;
  }
}

const STORAGE_KEY = 'tankerseva_supplier_bids_local_v1';

interface PersistedBidsState {
  bids: SubmittedBid[];
  bookmarkedIds: string[];
}

async function readStorage(): Promise<PersistedBidsState | null> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      const storage = (globalThis as { localStorage?: { getItem?: (k: string) => string | null } })
        .localStorage;
      raw = storage?.getItem?.(STORAGE_KEY) ?? null;
    } else {
      raw = await SecureStore.getItemAsync(STORAGE_KEY);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedBidsState>;
    return {
      bids: Array.isArray(parsed.bids) ? parsed.bids : [],
      bookmarkedIds: Array.isArray(parsed.bookmarkedIds) ? parsed.bookmarkedIds : [],
    };
  } catch {
    return null;
  }
}

async function writeStorage(state: PersistedBidsState): Promise<void> {
  try {
    const serialized = JSON.stringify(state);
    if (Platform.OS === 'web') {
      const storage = (globalThis as { localStorage?: { setItem?: (k: string, v: string) => void } })
        .localStorage;
      storage?.setItem?.(STORAGE_KEY, serialized);
    } else {
      await SecureStore.setItemAsync(STORAGE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
}

interface BidsStoreState extends PersistedBidsState {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggleBookmark: (id: string) => Promise<void>;
  addBid: (bid: Omit<SubmittedBid, 'id' | 'placedAt'>) => Promise<SubmittedBid>;
}

export const useBidsStore = create<BidsStoreState>((set, get) => ({
  bids: [],
  bookmarkedIds: [],
  hydrated: false,

  hydrate: async () => {
    const saved = await readStorage();
    set({
      bids: saved?.bids ?? [],
      bookmarkedIds: saved?.bookmarkedIds ?? [],
      hydrated: true,
    });
  },

  toggleBookmark: async (id) => {
    const current = get().bookmarkedIds;
    const nextIds = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    const next: PersistedBidsState = { bids: get().bids, bookmarkedIds: nextIds };
    set(next);
    await writeStorage(next);
  },

  addBid: async (input) => {
    const record: SubmittedBid = {
      ...input,
      id: `BID-${Date.now().toString(36).toUpperCase()}`,
      placedAt: new Date().toISOString(),
    };
    const next: PersistedBidsState = {
      bids: [record, ...get().bids],
      bookmarkedIds: get().bookmarkedIds,
    };
    set(next);
    await writeStorage(next);
    return record;
  },
}));
