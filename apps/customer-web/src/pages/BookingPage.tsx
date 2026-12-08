import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Loader2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BOOKING_TYPES,
  TANKER_CAPACITIES,
  WATER_CATEGORIES,
  type BookingType,
  type WaterCategory,
} from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

export function BookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const initialType = (searchParams.get('type') as BookingType) || BOOKING_TYPES.INSTANT;
  const initialCategory =
    (searchParams.get('category') as WaterCategory) || WATER_CATEGORIES.DRINKING;
  const initialCapacity = Number(searchParams.get('capacity')) || 10000;

  const [bookingType, setBookingType] = useState<BookingType>(initialType);
  const [waterCategory, setWaterCategory] = useState<WaterCategory>(initialCategory);
  const [drinkingCapacity, setDrinkingCapacity] = useState<number>(initialCapacity);
  const [nonDrinkingCapacity, setNonDrinkingCapacity] = useState<number>(initialCapacity);
  const [cityId, setCityId] = useState<string>('');
  const [zoneId, setZoneId] = useState<string>('');
  const [locality, setLocality] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');
  const [scheduledDate, setScheduledDate] = useState<string>(
    new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10)
  );
  const [scheduledSlotCode, setScheduledSlotCode] = useState<string>('');
  const [houseOrFlat, setHouseOrFlat] = useState('');
  const [landmark, setLandmark] = useState('');
  const [contactName, setContactName] = useState(user?.name ?? '');
  const [contactMobile, setContactMobile] = useState(user?.mobile ?? '');
  const [instructions, setInstructions] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [coords, setCoords] = useState<[number, number]>([78.4867, 17.385]);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      if (!contactName) setContactName(user.name);
      if (!contactMobile) setContactMobile(user.mobile);
    }
  }, [user, contactName, contactMobile]);

  const { data: citiesRes } = useQuery({
    queryKey: ['public-cities'],
    queryFn: () => api.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];
  const selectedCity = cities.find((c) => c.id === cityId);

  useEffect(() => {
    if (!cityId && cities.length > 0) {
      setCityId(cities[0].id);
      setCoords(cities[0].center.coordinates);
    }
  }, [cities, cityId]);

  const { data: zonesRes } = useQuery({
    queryKey: ['city-zones', cityId],
    queryFn: () => api.cities.listZones(cityId),
    enabled: Boolean(cityId),
  });
  const zones = zonesRes?.data ?? [];
  const selectedZone = zones.find((z) => z.id === zoneId);

  useEffect(() => {
    if (zones.length > 0 && !zones.some((z) => z.id === zoneId)) {
      setZoneId(zones[0].id);
    }
  }, [zones, zoneId]);

  const { data: slotsRes } = useQuery({
    queryKey: ['city-slots', cityId, scheduledDate, zoneId],
    queryFn: () => api.cities.getSlots(cityId, scheduledDate, zoneId || undefined),
    enabled: Boolean(cityId && bookingType === BOOKING_TYPES.SCHEDULED && scheduledDate),
  });
  const slots = slotsRes?.data ?? [];

  useEffect(() => {
    if (bookingType === BOOKING_TYPES.SCHEDULED && slots.length > 0 && !scheduledSlotCode) {
      const firstAvail = slots.find((s) => s.available);
      if (firstAvail) setScheduledSlotCode(firstAvail.code);
    }
  }, [bookingType, slots, scheduledSlotCode]);

  const itemsPayload =
    waterCategory === WATER_CATEGORIES.BOTH
      ? [
          { waterCategory: 'DRINKING' as const, capacityLiters: drinkingCapacity },
          { waterCategory: 'NON_DRINKING' as const, capacityLiters: nonDrinkingCapacity },
        ]
      : [
          {
            waterCategory:
              waterCategory === 'DRINKING' ? ('DRINKING' as const) : ('NON_DRINKING' as const),
            capacityLiters: waterCategory === 'DRINKING' ? drinkingCapacity : nonDrinkingCapacity,
          },
        ];

  const {
    data: quoteRes,
    isFetching: quoteLoading,
    error: quoteError,
  } = useQuery({
    queryKey: [
      'quote',
      cityId,
      zoneId,
      bookingType,
      waterCategory,
      drinkingCapacity,
      nonDrinkingCapacity,
      coords,
      couponCode,
    ],
    queryFn: () =>
      api.pricing.calculateQuote({
        cityId,
        zoneId: zoneId || undefined,
        bookingType,
        waterCategory,
        items: itemsPayload,
        deliveryLocation: { type: 'Point', coordinates: coords },
        scheduledDate: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledDate : undefined,
        scheduledSlotCode: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledSlotCode : undefined,
        couponCode: couponCode.trim() || undefined,
      }),
    enabled: Boolean(cityId),
  });

  const createBookingMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg('');
      if (!user) {
        navigate('/login?redirect=/book');
        return null;
      }
      if (!houseOrFlat.trim()) {
        throw new Error('Please enter your house, flat, building or street.');
      }
      const composedLandmark = [locality.trim(), landmark.trim(), pincode ? `PIN ${pincode}` : '']
        .filter(Boolean)
        .join(' · ');

      const created = await api.bookings.create(
        {
          cityId,
          zoneId: zoneId || undefined,
          bookingType,
          waterCategory,
          items: itemsPayload,
          deliveryLocation: { type: 'Point', coordinates: coords },
          scheduledDate: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledDate : undefined,
          scheduledSlotCode: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledSlotCode : undefined,
          couponCode: couponCode.trim() || undefined,
          deliveryAddress: {
            label: 'Delivery Site',
            houseOrFlat: houseOrFlat.trim(),
            landmark: composedLandmark || 'Main Gate',
            cityId,
            zoneId: zoneId || undefined,
            location: { type: 'Point', coordinates: coords },
            contactName: contactName.trim() || user.name,
            contactMobile: contactMobile.trim() || user.mobile,
            deliveryInstructions: instructions.trim() || undefined,
          },
        },
        `web-${Date.now()}`
      );
      return created.data;
    },
    onSuccess: (booking) => {
      if (booking) {
        navigate(`/bookings/${booking.id}?pay=advance`);
      }
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || 'Could not create booking');
    },
  });

  const quote = quoteRes?.data;
  const availableCapacities: number[] =
    selectedCity?.enabledCapacitiesLiters && selectedCity.enabledCapacitiesLiters.length > 0
      ? selectedCity.enabledCapacitiesLiters
      : TANKER_CAPACITIES.map((c) => c.liters);

  const detectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser.');
      return;
    }
    setGpsStatus('Detecting GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([
          Number(pos.coords.longitude.toFixed(6)),
          Number(pos.coords.latitude.toFixed(6)),
        ]);
        setGpsStatus('GPS location updated.');
      },
      () => {
        setGpsStatus('Could not fetch GPS. Using selected city/zone center.');
      }
    );
  };

  const activeCapacityLabel =
    waterCategory === WATER_CATEGORIES.BOTH
      ? `${drinkingCapacity / 1000} KL + ${nonDrinkingCapacity / 1000} KL`
      : `${(waterCategory === 'DRINKING' ? drinkingCapacity : nonDrinkingCapacity) / 1000} KL`;

  const selectedSlotLabel =
    slots.find((s) => s.code === scheduledSlotCode)?.label || scheduledSlotCode || 'Select slot';

  return (
    <div className="bg-[#F2FAFD] pb-16">
      {/* Page Header Band */}
      <section className="border-b border-slate-200 bg-[#D9E8EF] py-8 sm:py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-xs font-medium text-slate-500">
            <Link to="/" className="hover:text-[#0878C9]">
              Home
            </Link>{' '}
            <span className="mx-1">/</span>
            <span className="text-slate-700">Book a tanker</span>
          </div>

          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#123456] sm:text-4xl">
            Book a water tanker online
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm font-medium text-slate-700">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0878C9] text-xs font-bold text-white">
                1
              </span>
              <span>Choose location, tanker &amp; slot</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0878C9] text-xs font-bold text-white">
                2
              </span>
              <span>Pay 20% advance to confirm dispatch</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0878C9] text-xs font-bold text-white">
                3
              </span>
              <span>Live GPS track &amp; verify 4-digit gate PIN</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Form Column */}
          <div className="space-y-6 lg:col-span-8">
            {/* Step 1 Card: Delivery Location */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-bold text-[#123456]">1. Where should we deliver?</h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">City</label>
                  <select
                    value={cityId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCityId(nextId);
                      const nextCity = cities.find((c) => c.id === nextId);
                      if (nextCity) setCoords(nextCity.center.coordinates);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.state})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Zone</label>
                  <select
                    value={zoneId}
                    onChange={(e) => {
                      const nextZoneId = e.target.value;
                      setZoneId(nextZoneId);
                      const z = zones.find((item) => item.id === nextZoneId);
                      if (z?.center?.coordinates) {
                        setCoords(z.center.coordinates);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Area / Locality
                  </label>
                  <input
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="e.g. KPHB Colony / Indiranagar"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                  />
                </div>
              </div>

              {/* Map / GPS Box */}
              <div className="mt-4 rounded-xl border border-slate-200 bg-[#F2FAFD]/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">
                      Delivery GPS Pin (for accurate distance &amp; driver routing)
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Coordinates: <span className="font-mono">{coords[1].toFixed(4)}, {coords[0].toFixed(4)}</span>
                      {gpsStatus ? ` · ${gpsStatus}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={detectGps}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#123456] shadow-sm transition hover:bg-slate-100"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#0878C9]" />
                    Use current GPS location
                  </button>
                </div>
              </div>

              {/* Address Lines */}
              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    House / flat, building and street *
                  </label>
                  <input
                    type="text"
                    value={houseOrFlat}
                    onChange={(e) => setHouseOrFlat(e.target.value)}
                    placeholder="e.g. Flat 302, Sri Venkateswara Residency, Road 4"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Pincode
                    </label>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="6-digit pincode"
                      maxLength={6}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Where is your tank? (helps the driver)
                    </label>
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g. Sump at the back — side lane"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Landmark
                    </label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near Main Gate"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Receiver Name
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Full name"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Receiver Mobile
                    </label>
                    <input
                      type="tel"
                      value={contactMobile}
                      onChange={(e) => setContactMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2 Card: Tanker & Slot */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 className="text-lg font-bold text-[#123456]">2. Choose tanker &amp; slot</h2>

              {/* Water Category */}
              <div className="mt-5">
                <label className="mb-2 block text-xs font-semibold text-slate-700">
                  Water Category
                </label>
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-[#F2FAFD] p-1.5">
                  {[
                    { value: WATER_CATEGORIES.DRINKING, label: 'Drinking' },
                    { value: WATER_CATEGORIES.NON_DRINKING, label: 'Non-Drinking' },
                    { value: WATER_CATEGORIES.BOTH, label: 'Both Tankers' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setWaterCategory(opt.value)}
                      className={`rounded-lg py-2.5 text-xs font-semibold transition sm:text-sm ${
                        waterCategory === opt.value
                          ? 'bg-[#0878C9] text-white shadow-sm'
                          : 'text-slate-600 hover:text-[#123456]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tanker Capacity */}
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {(waterCategory === WATER_CATEGORIES.DRINKING ||
                  waterCategory === WATER_CATEGORIES.BOTH) && (
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-700">
                      Drinking Tanker Size
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {availableCapacities.map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => setDrinkingCapacity(cap)}
                          className={`rounded-xl border py-2.5 text-xs font-semibold transition sm:text-sm ${
                            drinkingCapacity === cap
                              ? 'border-[#0878C9] bg-[#D9E8EF]/60 text-[#0878C9]'
                              : 'border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {cap / 1000} KL
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(waterCategory === WATER_CATEGORIES.NON_DRINKING ||
                  waterCategory === WATER_CATEGORIES.BOTH) && (
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-700">
                      Non-Drinking Tanker Size
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {availableCapacities.map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => setNonDrinkingCapacity(cap)}
                          className={`rounded-xl border py-2.5 text-xs font-semibold transition sm:text-sm ${
                            nonDrinkingCapacity === cap
                              ? 'border-[#0878C9] bg-[#D9E8EF]/60 text-[#0878C9]'
                              : 'border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {cap / 1000} KL
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Instant vs Scheduled */}
              <div className="mt-5">
                <label className="mb-2 block text-xs font-semibold text-slate-700">
                  Delivery Timing
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setBookingType(BOOKING_TYPES.INSTANT)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                      bookingType === BOOKING_TYPES.INSTANT
                        ? 'border-[#0878C9] bg-[#D9E8EF]/60 text-[#0878C9]'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Truck className="h-4 w-4" />
                    Instant Dispatch
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingType(BOOKING_TYPES.SCHEDULED)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                      bookingType === BOOKING_TYPES.SCHEDULED
                        ? 'border-[#0878C9] bg-[#D9E8EF]/60 text-[#0878C9]'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    Scheduled Slot
                  </button>
                </div>
              </div>

              {bookingType === BOOKING_TYPES.SCHEDULED && (
                <div className="mt-5 grid gap-4 rounded-xl border border-slate-200 bg-[#F2FAFD] p-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Delivery Date
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Available Time Slots
                    </label>
                    <select
                      value={scheduledSlotCode}
                      onChange={(e) => setScheduledSlotCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#123456] focus:border-[#0878C9] focus:outline-none"
                    >
                      <option value="">Select a slot</option>
                      {slots.map((s) => (
                        <option key={s.code} value={s.code} disabled={!s.available}>
                          {s.label} ({s.remainingCapacity} left)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Coupon */}
              <div className="mt-5">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-[#0878C9]" />
                  Promo / Coupon Code (optional)
                </label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code e.g. FIRST50"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase text-[#123456] focus:border-[#0878C9] focus:outline-none sm:max-w-xs"
                />
              </div>
            </div>
          </div>

          {/* Right Sticky "Your order" Card */}
          <div className="lg:col-span-4">
            <div className="space-y-4 lg:sticky lg:top-24">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-[#123456]">Your order</h2>

                <div className="mt-4 space-y-2.5 border-b border-slate-100 pb-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Tanker</span>
                    <span className="font-semibold text-[#123456]">
                      {activeCapacityLabel} ·{' '}
                      {waterCategory === 'BOTH'
                        ? 'Drinking + Non-Drinking'
                        : waterCategory === 'DRINKING'
                        ? 'Drinking'
                        : 'Non-Drinking'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Deliver to</span>
                    <span className="text-right font-semibold text-[#123456]">
                      {[locality.trim(), selectedZone?.name, selectedCity?.name]
                        .filter(Boolean)
                        .join(', ') || 'Select city & zone'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">When</span>
                    <span className="font-semibold text-[#123456]">
                      {bookingType === BOOKING_TYPES.INSTANT
                        ? 'Instant dispatch'
                        : `${scheduledDate} · ${selectedSlotLabel}`}
                    </span>
                  </div>
                </div>

                {/* Live Quote Breakdown */}
                <div className="mt-4">
                  {quoteLoading ? (
                    <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-[#0878C9]" />
                      Calculating live zone pricing...
                    </div>
                  ) : quoteError ? (
                    <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                      {quoteError instanceof Error
                        ? quoteError.message
                        : 'Location is outside active service geofence.'}
                    </div>
                  ) : quote ? (
                    <div className="space-y-2 text-xs text-slate-600">
                      {quote.items.map((it, idx) => (
                        <div key={idx} className="space-y-1 border-b border-slate-100 pb-2">
                          <div className="flex justify-between font-medium text-slate-800">
                            <span>
                              {it.capacityLiters / 1000} KL {it.waterCategory}
                            </span>
                            <span>{formatCurrencyMinor(it.breakdown.totalMinor)}</span>
                          </div>
                          <div className="flex justify-between text-slate-500">
                            <span>Base + Distance</span>
                            <span>
                              {formatCurrencyMinor(
                                it.breakdown.basePriceMinor + it.breakdown.distanceChargeMinor
                              )}
                            </span>
                          </div>
                          <div className="flex justify-between text-slate-500">
                            <span>Platform &amp; Taxes</span>
                            <span>
                              {formatCurrencyMinor(
                                it.breakdown.platformFeeMinor + it.breakdown.taxMinor
                              )}
                            </span>
                          </div>
                        </div>
                      ))}

                      <div className="flex items-center justify-between pt-1 text-base font-extrabold text-[#123456]">
                        <span>Total</span>
                        <span>{formatCurrencyMinor(quote.totalMinor)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-[#0878C9]">
                        <span>Advance due to confirm</span>
                        <span>{formatCurrencyMinor(quote.advanceAmountMinor)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>Balance on delivery (UPI / Cash)</span>
                        <span>{formatCurrencyMinor(quote.remainingAmountMinor)}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Fixed transparent pricing calculated automatically before you pay.
                    </p>
                  )}
                </div>

                {errorMsg && (
                  <div className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
                    {errorMsg}
                  </div>
                )}

                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    disabled={createBookingMutation.isPending || Boolean(quoteError) || !cityId}
                    onClick={() => createBookingMutation.mutate()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0878C9] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#024738] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {createBookingMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Droplets className="h-4 w-4" />
                    )}
                    {user ? 'Confirm & Pay Advance' : 'Login & Book Tanker'}
                  </button>

                  {!houseOrFlat.trim() && (
                    <p className="text-center text-xs text-slate-500">
                      Add your house or flat and street to complete booking.
                    </p>
                  )}

                  <a
                    href="https://wa.me/9118001028265?text=Hi%20TankerSeva%2C%20please%20help%20me%20book%20a%20water%20tanker"
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Book on WhatsApp instead
                  </a>

                  <p className="text-center text-xs text-slate-500">
                    Or call{' '}
                    <a href="tel:+9118001028265" className="font-semibold text-[#0878C9]">
                      +91 1800-102-8265
                    </a>{' '}
                    · 6 AM – 11 PM
                  </p>
                </div>
              </div>

              {/* Trust Checks Box */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <ul className="space-y-2.5 text-xs text-slate-600">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Cancelling is free until a tanker is assigned to your booking</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Pay 20% advance online; balance by UPI or cash when the tanker arrives</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>Verify delivery with your permanent 4-digit customer gate PIN</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
