import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, Sparkles } from 'lucide-react';
import { PageHeader, StatusPill } from '../components/AdminUi';
import { adminHttpClient } from '../services/api';

interface SubcategoryRow {
  slug: string;
  title: string;
  description: string;
  startingPriceMinor: number;
  durationLabel?: string;
  bookingMode: string;
  isActive: boolean;
}

interface CategoryRow {
  _id: string;
  slug: string;
  name: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  subcategories: SubcategoryRow[];
}

interface ServiceBookingRow {
  _id: string;
  categorySlug: string;
  serviceTitle: string;
  address: string;
  contactPhone: string;
  preferredDate: string;
  preferredSlot: string;
  estimatedPriceMinor: number;
  status: string;
}

export function ServiceCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'categories' | 'bookings'>('categories');

  const { data: categories = [], isLoading: loadingCats } = useQuery({
    queryKey: ['admin-service-categories'],
    queryFn: async () =>
      (await adminHttpClient.get<CategoryRow[]>('/services/admin/categories')).data,
  });

  const { data: bookings = [], isLoading: loadingBookings } = useQuery({
    queryKey: ['admin-service-bookings'],
    queryFn: async () =>
      (await adminHttpClient.get<ServiceBookingRow[]>('/services/admin/bookings')).data,
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminHttpClient.patch(`/services/admin/categories/${id}`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-service-categories'] }),
  });

  const seedMutation = useMutation({
    mutationFn: () => adminHttpClient.post('/services/admin/seed', {}),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-service-categories'] }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      adminHttpClient.patch(`/services/admin/bookings/${id}`, { status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-service-bookings'] }),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Service Catalog"
        subtitle="Manage Water Tanker, Tank Cleaning, RO Service & AMC, Pump & Plumbing, and Cook & Cleaning."
        icon={LayoutGrid}
        breadcrumb="Service Catalog"
        actions={
          <button
            type="button"
            onClick={() => seedMutation.mutate()}
            disabled={seedMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {seedMutation.isPending ? 'Seeding...' : 'Seed Default Categories'}
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('categories')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'categories'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Categories ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('bookings')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'bookings'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Service Bookings ({bookings.length})
        </button>
      </div>

      {tab === 'categories' ? (
        loadingCats ? (
          <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-sm text-slate-400">
            Loading service categories...
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {categories.map((cat) => (
              <div
                key={cat._id}
                className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">{cat.name}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{cat.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleMutation.mutate({ id: cat._id, isActive: !cat.isActive })}
                    className="focus:outline-none"
                  >
                    <StatusPill
                      label={cat.isActive ? 'Active' : 'Disabled'}
                      tone={cat.isActive ? 'green' : 'slate'}
                    />
                  </button>
                </div>
                <div className="mt-4 space-y-2">
                  {cat.subcategories.map((sub) => (
                    <div
                      key={sub.slug}
                      className="flex items-center justify-between rounded-xl bg-[#F4F8F6] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#0F172A]">{sub.title}</span>
                        <span className="ml-2 text-slate-500">({sub.bookingMode})</span>
                      </div>
                      <span className="font-extrabold text-[#059669]">
                        ₹{Math.round((sub.startingPriceMinor || 0) / 100)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : loadingBookings ? (
        <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-sm text-slate-400">
          Loading service bookings...
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div
              key={b._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2EAE6] bg-white p-4 shadow-card"
            >
              <div>
                <p className="text-sm font-bold text-[#0F172A]">{b.serviceTitle}</p>
                <p className="text-xs text-slate-500">
                  {b.address} · {b.contactPhone} · {b.preferredDate} ({b.preferredSlot})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill label={b.status} tone={b.status === 'PENDING' ? 'amber' : 'green'} />
                {b.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: b._id, status: 'ASSIGNED' })}
                    className="rounded-xl bg-[#064E3B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#053E2F]"
                  >
                    Mark Assigned
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
