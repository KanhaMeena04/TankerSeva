import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminHttpClient } from '../services/api';

interface SavedAddressItem {
  label?: string;
  houseOrFlat?: string;
  street?: string;
  pincode?: string;
}

interface RecentBookingItem {
  id: string;
  bookingCode: string;
  status: string;
  bookingType: string;
  totalAmountMinor: number;
  createdAt: string;
}

interface CustomerRow {
  id: string;
  name: string;
  mobile: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  savedAddresses: SavedAddressItem[];
  totalBookings: number;
  activeBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  recentBookings: RecentBookingItem[];
}

export function CustomersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CustomerRow | null>(null);

  const { data: customersRaw, isLoading } = useQuery({
    queryKey: ['admin-customers'],
    queryFn: async () => (await adminHttpClient.get<CustomerRow[]>('/admin/customers')).data,
  });
  const customers = Array.isArray(customersRaw) ? customersRaw : [];

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminHttpClient.patch(`/admin/customers/${id}/status`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
  });

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.mobile.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#123456]">Customers Management</h1>
          <p className="text-sm text-[#64748B]">
            All registered customers from Mobile App &amp; Website ({customers.length} total)
          </p>
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or mobile..."
          className="w-72 rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading customers...</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3">Addresses</th>
                <th className="px-4 py-3">Bookings</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-[#123456]">{c.name}</td>
                  <td className="px-4 py-3 text-slate-600">{c.mobile}</td>
                  <td className="px-4 py-3 text-slate-600">{c.savedAddresses.length}</td>
                  <td className="px-4 py-3">
                    <span className="font-bold text-[#0878C9]">{c.totalBookings}</span>
                    <span className="ml-1 text-xs text-slate-500">({c.activeBookings} active)</span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        c.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      onClick={() => setSelected(c)}
                      className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-[#123456] hover:bg-slate-200"
                    >
                      View Details
                    </button>
                    <button
                      onClick={() => statusMutation.mutate({ id: c.id, isActive: !c.isActive })}
                      className={`rounded-lg px-3 py-1 text-xs font-semibold text-white ${
                        c.isActive ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      {c.isActive ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-xl font-bold text-[#123456]">{selected.name}</h2>
                <p className="text-sm text-slate-500">
                  {selected.mobile} {selected.email ? `· ${selected.email}` : ''}
                </p>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-bold text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-3">
              <div className="rounded-xl bg-sky-50 p-3 text-center">
                <p className="text-lg font-extrabold text-[#0878C9]">{selected.totalBookings}</p>
                <p className="text-xs text-slate-600">Total</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 text-center">
                <p className="text-lg font-extrabold text-amber-700">{selected.activeBookings}</p>
                <p className="text-xs text-slate-600">Active</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 text-center">
                <p className="text-lg font-extrabold text-emerald-700">{selected.completedBookings}</p>
                <p className="text-xs text-slate-600">Completed</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3 text-center">
                <p className="text-lg font-extrabold text-rose-700">{selected.cancelledBookings}</p>
                <p className="text-xs text-slate-600">Cancelled</p>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-sm font-bold text-[#123456]">Saved Addresses</h3>
              {selected.savedAddresses.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">No saved addresses.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {selected.savedAddresses.map((addr, i) => (
                    <div key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <span className="font-bold">{addr.label || 'Address'}:</span>{' '}
                      {[addr.houseOrFlat, addr.street, addr.pincode].filter(Boolean).join(', ')}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-5">
              <h3 className="text-sm font-bold text-[#123456]">Recent Bookings</h3>
              {selected.recentBookings.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">No bookings yet.</p>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {selected.recentBookings.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-[#123456]">{b.bookingCode}</span>
                      <span className="text-slate-500">{b.bookingType}</span>
                      <span className="font-semibold text-[#0878C9]">
                        ₹{Math.round(b.totalAmountMinor / 100)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
