import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, LayoutGrid, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { PageHeader, StatusPill } from '../components/AdminUi';
import { ImageUploadField } from '../components/ImageUploadField';
import { adminHttpClient } from '../services/api';

interface SubcategoryRow {
  slug: string;
  title: string;
  description: string;
  startingPriceMinor: number;
  durationLabel?: string;
  bookingMode: 'INSTANT' | 'SCHEDULED' | 'ENQUIRY' | 'SERVICE_REQUEST';
  imageUrl?: string;
  isActive: boolean;
}

interface CategoryRow {
  _id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl?: string;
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

const makeSlug = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `svc-${Date.now().toString(36)}`;

export function ServiceCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'categories' | 'bookings'>('categories');
  const [toast, setToast] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catOrder, setCatOrder] = useState('1');
  const [subcategories, setSubcategories] = useState<
    Array<{
      title: string;
      slug: string;
      description: string;
      priceInr: string;
      durationLabel: string;
      bookingMode: SubcategoryRow['bookingMode'];
    }>
  >([]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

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

  const openCreateModal = () => {
    setEditingId(null);
    setCatName('');
    setCatSlug('');
    setCatDesc('');
    setCatImageUrl('');
    setCatOrder(String(categories.length + 1));
    setSubcategories([
      {
        title: '',
        slug: '',
        description: '',
        priceInr: '',
        durationLabel: '',
        bookingMode: 'SERVICE_REQUEST',
      },
    ]);
    setModalOpen(true);
  };

  const openEditModal = (cat: CategoryRow) => {
    setEditingId(cat._id);
    setCatName(cat.name);
    setCatSlug(cat.slug);
    setCatDesc(cat.description);
    setCatImageUrl(cat.imageUrl ?? '');
    setCatOrder(String(cat.displayOrder ?? 1));
    setSubcategories(
      (cat.subcategories ?? []).map((s) => ({
        title: s.title,
        slug: s.slug,
        description: s.description,
        priceInr: String(Math.round((s.startingPriceMinor || 0) / 100)),
        durationLabel: s.durationLabel ?? '',
        bookingMode: (s.bookingMode as SubcategoryRow['bookingMode']) || 'SERVICE_REQUEST',
      }))
    );
    setModalOpen(true);
  };

  const saveCategoryMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: catName.trim(),
        slug: (catSlug.trim() || makeSlug(catName)).toLowerCase(),
        description: catDesc.trim() || `${catName.trim()} service`,
        imageUrl: catImageUrl.trim() || undefined,
        displayOrder: Number(catOrder) || 1,
        isActive: true,
        subcategories: subcategories
          .filter((s) => s.title.trim().length >= 2)
          .map((s) => ({
            title: s.title.trim(),
            slug: (s.slug.trim() || makeSlug(s.title)).toLowerCase(),
            description: s.description.trim() || `${s.title.trim()} service`,
            startingPriceMinor: Math.max(0, Math.round(Number(s.priceInr || 0) * 100)),
            durationLabel: s.durationLabel.trim() || undefined,
            bookingMode: s.bookingMode,
            isActive: true,
          })),
      };
      if (editingId) {
        return adminHttpClient.patch(`/services/admin/categories/${editingId}`, payload);
      }
      return adminHttpClient.post('/services/admin/categories', payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      showToast(editingId ? 'Service category updated!' : 'Service category created!');
      void queryClient.invalidateQueries({ queryKey: ['admin-service-categories'] });
    },
    onError: (err) => {
      const msg = (err as { message?: string })?.message || 'Failed to save category';
      showToast(`Error: ${msg}`);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminHttpClient.patch(`/services/admin/categories/${id}`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-service-categories'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminHttpClient.delete(`/services/admin/categories/${id}`),
    onSuccess: () => {
      showToast('Service category deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin-service-categories'] });
    },
  });

  const seedMutation = useMutation({
    mutationFn: () => adminHttpClient.post('/services/admin/seed', {}),
    onSuccess: () => {
      showToast('Default categories seeded!');
      void queryClient.invalidateQueries({ queryKey: ['admin-service-categories'] });
    },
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
        subtitle="Create & manage service categories, sub-services, pricing and images synced live to App & Website."
        icon={LayoutGrid}
        breadcrumb="Service Catalog"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Service Category
            </button>
            <button
              type="button"
              onClick={() => seedMutation.mutate()}
              disabled={seedMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2 text-xs font-bold text-[#064E3B] hover:bg-[#D7F5E5]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {seedMutation.isPending ? 'Seeding...' : 'Seed Defaults'}
            </button>
          </div>
        }
      />

      {toast && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#064E3B]">
          {toast}
        </div>
      )}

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
        ) : categories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBEAD9] bg-white p-10 text-center">
            <p className="text-sm font-bold text-[#0F172A]">No Service Categories Yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Click "Create Service Category" to add your main categories, sub-services, and pricing.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {categories.map((cat) => (
              <div
                key={cat._id}
                className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    {cat.imageUrl && (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                      />
                    )}
                    <div>
                      <h2 className="text-base font-extrabold text-[#0F172A]">{cat.name}</h2>
                      <p className="mt-0.5 text-xs text-slate-500">{cat.description}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      className="rounded-lg border border-[#DCE6E2] p-1.5 text-slate-600 hover:bg-slate-50"
                      title="Edit"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Delete "${cat.name}"?`)) {
                          deleteMutation.mutate(cat._id);
                        }
                      }}
                      className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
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
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-sm text-slate-400">
          No service bookings yet.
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2EAE6] bg-[#F6FCF9] px-5 py-4">
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                {editingId ? 'Edit Service Category' : 'Create Service Category & Sub-services'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveCategoryMutation.mutate();
              }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Category Name *
                    </label>
                    <input
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="e.g. Water Tanker"
                      className="w-full rounded-xl border border-[#DCE6E2] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Slug (auto if blank)
                    </label>
                    <input
                      value={catSlug}
                      onChange={(e) => setCatSlug(e.target.value)}
                      placeholder="e.g. water-tanker"
                      className="w-full rounded-xl border border-[#DCE6E2] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600">
                      Display Order
                    </label>
                    <input
                      type="number"
                      value={catOrder}
                      onChange={(e) => setCatOrder(e.target.value)}
                      className="w-full rounded-xl border border-[#DCE6E2] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Description *
                  </label>
                  <input
                    required
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Short description for Customer App & Website"
                    className="w-full rounded-xl border border-[#DCE6E2] px-3 py-2 text-xs"
                  />
                </div>

                <ImageUploadField
                  label="Category Image"
                  value={catImageUrl}
                  onChange={setCatImageUrl}
                  folder="services"
                />

                <div className="space-y-2 border-t border-[#E2EAE6] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#0F172A]">
                      Sub-Categories / Services ({subcategories.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSubcategories((prev) => [
                          ...prev,
                          {
                            title: '',
                            slug: '',
                            description: '',
                            priceInr: '',
                            durationLabel: '',
                            bookingMode: 'SERVICE_REQUEST',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EAFBF1] px-2.5 py-1 text-[11px] font-bold text-[#064E3B]"
                    >
                      <Plus className="h-3 w-3" /> Add Sub-Service
                    </button>
                  </div>

                  {subcategories.map((sub, idx) => (
                    <div
                      key={idx}
                      className="space-y-2 rounded-xl border border-[#E2EAE6] bg-[#F8FBF9] p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          required
                          placeholder="Sub-service Title *"
                          value={sub.title}
                          onChange={(e) =>
                            setSubcategories((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          placeholder="Starting Price (₹)"
                          value={sub.priceInr}
                          onChange={(e) =>
                            setSubcategories((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, priceInr: e.target.value } : item
                              )
                            )
                          }
                          className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <select
                          value={sub.bookingMode}
                          onChange={(e) =>
                            setSubcategories((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      bookingMode: e.target.value as SubcategoryRow['bookingMode'],
                                    }
                                  : item
                              )
                            )
                          }
                          className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="INSTANT">Instant</option>
                          <option value="SCHEDULED">Scheduled</option>
                          <option value="SERVICE_REQUEST">Service Request</option>
                          <option value="ENQUIRY">Enquiry</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          placeholder="Description & details"
                          value={sub.description}
                          onChange={(e) =>
                            setSubcategories((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, description: e.target.value } : item
                              )
                            )
                          }
                          className="flex-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          placeholder="ETA (e.g. 30-45 mins)"
                          value={sub.durationLabel}
                          onChange={(e) =>
                            setSubcategories((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, durationLabel: e.target.value } : item
                              )
                            )
                          }
                          className="w-36 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                        />
                        {subcategories.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSubcategories((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded-lg bg-rose-50 p-1.5 text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2EAE6] bg-slate-50 px-5 py-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveCategoryMutation.isPending}
                  className="rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
                >
                  {saveCategoryMutation.isPending ? 'Saving...' : 'Save Service Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
