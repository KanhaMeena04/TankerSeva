import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { CreditCard, MapPin, Navigation, Plus, Trash2, User } from 'lucide-react';
import { SOCKET_EVENTS } from '@tankerseva/shared-constants';
import { formatCurrencyMinor, type TrackingPointDTO } from '@tankerseva/shared-types';
import { useAuth } from '../hooks/useAuth';
import { api, SOCKET_URL, webTokenStorage } from '../services/api';

export function LiveTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const [livePoints, setLivePoints] = useState<Record<string, TrackingPointDTO>>({});
  const [connected, setConnected] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['booking-tracking', id],
    queryFn: () => api.bookings.getTracking(id!),
    enabled: Boolean(id),
    refetchInterval: 10000,
  });

  useEffect(() => {
    const token = webTokenStorage.getAccessToken();
    if (!id || !token) return;

    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('connect', () => {
      setConnected(true);
      socket.emit(SOCKET_EVENTS.JOIN_BOOKING_ROOM, id);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on(SOCKET_EVENTS.DRIVER_LOCATION_BROADCAST, (point: TrackingPointDTO) => {
      setLivePoints((prev) => ({ ...prev, [point.bookingItemId]: point }));
    });

    return () => {
      socket.emit(SOCKET_EVENTS.LEAVE_BOOKING_ROOM, id);
      socket.disconnect();
    };
  }, [id]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2752]">Live Tanker Tracking</h1>
          <p className="text-xs text-slate-500">Real-time Socket.IO GPS updates during active delivery trips.</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            connected ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-600' : 'bg-[#F6E9C8]0'}`} />
          {connected ? 'Live Socket Connected' : 'Connecting...'}
        </span>
      </div>

      {isLoading ? (
        <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-400">Loading tracking data...</div>
      ) : (
        <div className="space-y-4">
          {(data?.data.items ?? []).map((entry) => {
            const point = livePoints[entry.item.id] ?? entry.latestPoint;
            return (
              <div key={entry.item.id} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-[#0F2752] flex items-center gap-2">
                    <Navigation className="h-4 w-4 text-brand-primary" />
                    <span>
                      {entry.item.waterCategory} — {entry.item.capacityLiters.toLocaleString()} L
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-brand-secondary">{entry.item.status}</span>
                </div>

                {point ? (
                  <div className="space-y-3">
                    <div className="overflow-hidden rounded-xl border border-[#E5D2A4] shadow-sm">
                      <iframe
                        title={`Live Tanker Map ${entry.item.id}`}
                        src={`https://maps.google.com/maps?q=${point.location.coordinates[1]},${point.location.coordinates[0]}&z=15&output=embed`}
                        className="h-64 w-full border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#E5D2A4]/60 p-4 text-xs">
                      <div className="space-y-1">
                        <div className="font-semibold text-[#0F2752]">
                          Live GPS: {point.location.coordinates[1].toFixed(5)},{' '}
                          {point.location.coordinates[0].toFixed(5)}
                        </div>
                        <div className="text-slate-600">
                          Speed: {point.speedKmh ?? 0} km/h · ETA: {point.etaMinutes ?? 'Calculating'} mins · Updated:{' '}
                          {new Date(point.recordedAt).toLocaleTimeString()}
                        </div>
                      </div>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${point.location.coordinates[1]},${point.location.coordinates[0]}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2752] px-3 py-2 text-xs font-bold text-white hover:opacity-90"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Open in Google Maps
                      </a>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-[#F6E9C8] p-4 text-xs text-slate-500">
                    GPS tracking begins automatically when the supplier/driver starts the active trip.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PaymentsPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['my-payments'],
    queryFn: () => api.payments.listMine(),
    enabled: Boolean(user),
  });

  const txs = data?.data ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <h1 className="text-2xl font-bold text-[#0F2752] flex items-center gap-2">
        <CreditCard className="h-6 w-6 text-brand-primary" />
        <span>Payment Transactions & Receipts</span>
      </h1>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-[#F6E9C8] text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Order ID</th>
              <th className="px-4 py-3">Purpose</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={6} className="p-6 text-center text-slate-400">Loading...</td></tr>
            ) : txs.length === 0 ? (
              <tr><td colSpan={6} className="p-6 text-center text-slate-500">No transactions yet.</td></tr>
            ) : (
              txs.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-3 font-mono text-xs">{tx.gatewayOrderId ?? tx.id}</td>
                  <td className="px-4 py-3">{tx.purpose}</td>
                  <td className="px-4 py-3">{tx.provider}</td>
                  <td className="px-4 py-3 font-semibold">{formatCurrencyMinor(tx.amountMinor)}</td>
                  <td className="px-4 py-3">{tx.status}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(tx.createdAt).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [language, setLanguage] = useState<'en' | 'hi'>(user?.language ?? 'en');
  const [houseOrFlat, setHouseOrFlat] = useState('');
  const [cityId, setCityId] = useState('');

  const { data: profileRes } = useQuery({
    queryKey: ['customer-profile'],
    queryFn: () => api.customers.getProfile(),
    enabled: Boolean(user),
  });

  const { data: citiesRes } = useQuery({
    queryKey: ['public-cities'],
    queryFn: () => api.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  const updateProfileMutation = useMutation({
    mutationFn: () => api.customers.updateProfile({ name, email: email || undefined, language }),
    onSuccess: () => void refreshUser(),
  });

  const addAddressMutation = useMutation({
    mutationFn: () => {
      const targetCity = cities.find((c) => c.id === cityId) ?? cities[0];
      return api.customers.addAddress({
        label: 'Saved Address',
        houseOrFlat,
        cityId: targetCity.id,
        location: targetCity.center,
        contactName: user?.name ?? 'Customer',
        contactMobile: user?.mobile ?? '+919800000001',
        isDefault: false,
      });
    },
    onSuccess: () => {
      setHouseOrFlat('');
      void queryClient.invalidateQueries({ queryKey: ['customer-profile'] });
    },
  });

  const deleteAddressMutation = useMutation({
    mutationFn: (addrId: string) => api.customers.deleteAddress(addrId),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['customer-profile'] }),
  });

  const addresses = profileRes?.data.addresses ?? [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm space-y-4">
        <h1 className="text-xl font-bold text-[#0F2752] flex items-center gap-2">
          <User className="h-5 w-5 text-brand-primary" />
          <span>Customer Profile</span>
        </h1>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => updateProfileMutation.mutate()}
          className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-semibold text-white"
        >
          Save Profile
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-[#0F2752] flex items-center gap-2">
          <MapPin className="h-5 w-5 text-brand-primary" />
          <span>Saved Delivery Addresses</span>
        </h2>

        <div className="flex flex-wrap gap-2">
          <select
            value={cityId || cities[0]?.id || ''}
            onChange={(e) => setCityId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <input
            type="text"
            value={houseOrFlat}
            onChange={(e) => setHouseOrFlat(e.target.value)}
            placeholder="House / Flat / Society"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => houseOrFlat && addAddressMutation.mutate()}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Add Address</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {addresses.map((addr) => (
            <div key={addr.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <div className="font-semibold text-[#0F2752]">{addr.houseOrFlat}</div>
                <div className="text-xs text-slate-500">
                  {addr.contactName} · {addr.contactMobile}
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteAddressMutation.mutate(addr.id)}
                className="text-red-500 hover:text-red-700 p-1"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
