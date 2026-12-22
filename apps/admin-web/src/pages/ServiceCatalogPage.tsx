import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
    queryFn: async () => (await adminHttpClient.get<CategoryRow[]>('/services/admin/categories')).data,
  });

  const { data: bookings = [], isLoading: loadingBookings } = useQuery({
    queryKey: ['admin-service-bookings'],
    queryFn: async () => (await adminHttpClient.get<ServiceBookingRow[]>('/services/admin/bookings')).data,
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
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#123456]">Service Catalog &amp; Multi-Service Bookings</h1>
          <p className="text-sm text-[#64748B]">
            Manage Water Tanker, Tank Cleaning, RO Service &amp; AMC, Pump &amp; Plumbing, and Cook &amp; Cleaning.
          </p>
        </div>
        <button
          onClick={() => seedMutation.mutate()}
          disabled={seedMutation.isPending}
          className="rounded-lg bg-[#0878C9] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0663A8]"
        >
          {seedMutation.isPending ? 'Seeding...' : 'Seed Default Categories'}
        </button>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setTab('categories')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            tab === 'categories' ? 'bg-[#0878C9] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          Categories ({categories.length})
        </button>
        <button
          onClick={() => setTab('bookings')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            tab === 'bookings' ? 'bg-[#0878C9] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          Service Bookings ({bookings.length})
        </button>
      </div>

      {tab === 'categories' ? (
        loadingCats ? (
          <p className="text-sm text-slate-500">Loading service categories...</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {categories.map((cat) => (
              <div key={cat._id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-[#123456]">{cat.name}</h2>
                    <p className="text-xs text-slate-500">{cat.description}</p>
                  </div>
                  <button
                    onClick={() => toggleMutation.mutate({ id: cat._id, isActive: !cat.isActive })}
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      cat.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {cat.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {cat.subcategories.map((sub) => (
                    <div
                      key={sub.slug}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#123456]">{sub.title}</span>
                        <span className="ml-2 text-slate-500">({sub.bookingMode})</span>
                      </div>
                      <span className="font-bold text-[#0878C9]">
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
        <p className="text-sm text-slate-500">Loading service bookings...</p>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div
              key={b._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <p className="font-bold text-[#123456]">{b.serviceTitle}</p>
                <p className="text-xs text-slate-600">
                  {b.address} · {b.contactPhone} · {b.preferredDate} ({b.preferredSlot})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800">
                  {b.status}
                </span>
                {b.status === 'PENDING' && (
                  <button
                    onClick={() => statusMutation.mutate({ id: b._id, status: 'ASSIGNED' })}
                    className="rounded-lg bg-[#0878C9] px-3 py-1.5 text-xs font-semibold text-white"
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
