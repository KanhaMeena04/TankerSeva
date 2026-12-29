import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  ShieldCheck,
  Tag,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BOOKING_TYPES, type BookingType } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

export function BookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const initialType = (searchParams.get('type') as BookingType) || BOOKING_TYPES.INSTANT;
  const initialCapacity = Number(searchParams.get('capacity')) || 6000;
  const initialVariant = searchParams.get('variant') === 'HALF' ? 'HALF' : 'FULL';
  const initialCityId = searchParams.get('cityId') || '';

  const [bookingType, setBookingType] = useState<BookingType>(initialType);
  const [capacityLiters, setCapacityLiters] = useState<number>(initialCapacity);
  const [tankerVariant, setTankerVariant] = useState<'FULL' | 'HALF'>(initialVariant);
  const [quantity, setQuantity] = useState<number>(1);
  const [isUrgent, setIsUrgent] = useState<boolean>(false);
  const [cityId, setCityId] = useState<string>(initialCityId);
  const [zoneId, setZoneId] = useState<string>('');
  const [locality, setLocality] = useState<string>('');
  const [pincode, setPincode] = useState<string>('');
  const [scheduledDate, setScheduledDate] = useState<string>(
    new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10)
  );
  const [scheduledSlotCode, setScheduledSlotCode] = useState<string>('');
  const [instantWindow, setInstantWindow] = useState<string>('');
  const [houseOrFlat, setHouseOrFlat] = useState('');
  const [landmark, setLandmark] = useState('');
  const [contactName, setContactName] = useState(user?.name ?? '');
  const [contactMobile, setContactMobile] = useState(user?.mobile ?? '');
  const [instructions, setInstructions] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [coords, setCoords] = useState<[number, number]>([75.7873, 26.9124]);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [showOrderOnMobile, setShowOrderOnMobile] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      if (!contactName) setContactName(user.name);
      if (!contactMobile) setContactMobile(user.mobile);
    }
  }, [user, contactName, contactMobile]);

  const { data: citiesRes, isLoading: citiesLoading, isError: citiesError, refetch: refetchCities } = useQuery({
    queryKey: ['public-cities'],
    queryFn: () => api.cities.listPublic(),
    retry: 3,
    retryDelay: 2000,
    refetchOnWindowFocus: true,
  });
  const cities = (citiesRes?.data ?? []).map((c) => ({ ...c, id: c.id || (c as { _id?: string })._id || '' }));
  const selectedCity = cities.find((c) => c.id === cityId);

  useEffect(() => {
    if (cities.length > 0 && (!cityId || !cities.some((c) => c.id === cityId))) {
      setCityId(cities[0].id);
      if (cities[0].center?.coordinates) setCoords(cities[0].center.coordinates);
    }
  }, [cities, cityId]);

  const { data: zonesRes, isLoading: zonesLoading } = useQuery({
    queryKey: ['city-zones', cityId],
    queryFn: () => api.cities.listZones(cityId),
    enabled: Boolean(cityId),
    retry: 3,
    retryDelay: 2000,
    refetchOnWindowFocus: true,
  });
  const zones = (zonesRes?.data ?? []).map((z) => ({ ...z, id: z.id || (z as { _id?: string })._id || '' }));
  const selectedZone = zones.find((z) => z.id === zoneId);

  useEffect(() => {
    if (zones.length > 0 && !zones.some((z) => z.id === zoneId)) {
      setZoneId(zones[0].id);
    }
  }, [zones, zoneId]);

  // Dynamic Catalog from Admin Panel + MongoDB
  const { data: catalogRes } = useQuery({
    queryKey: ['booking-catalog', cityId, zoneId],
    queryFn: () => api.pricing.getCatalog({ cityId, zoneId: zoneId || undefined }),
    enabled: Boolean(cityId),
  });
  const catalog = catalogRes?.data;
  const tankersCatalog = catalog?.tankers ?? [];
  const selectedTankerMeta =
    tankersCatalog.find((t) => t.capacityLiters === capacityLiters) ?? tankersCatalog[0];

  useEffect(() => {
    if (tankersCatalog.length > 0 && !tankersCatalog.some((t) => t.capacityLiters === capacityLiters)) {
      const def = tankersCatalog.find((t) => t.capacityLiters === 6000) ?? tankersCatalog[0];
      setCapacityLiters(def.capacityLiters);
    }
  }, [tankersCatalog, capacityLiters]);

  useEffect(() => {
    if (selectedTankerMeta && !selectedTankerMeta.supportsHalfTanker && tankerVariant === 'HALF') {
      setTankerVariant('FULL');
    }
  }, [selectedTankerMeta, tankerVariant]);

  useEffect(() => {
    if (!instantWindow && catalog?.instantDeliveryWindows?.length) {
      setInstantWindow(catalog.instantDeliveryWindows[0]);
    }
  }, [catalog?.instantDeliveryWindows, instantWindow]);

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

  const effectiveVariant: 'FULL' | 'HALF' =
    selectedTankerMeta?.supportsHalfTanker && tankerVariant === 'HALF' ? 'HALF' : 'FULL';

  const itemsPayload = [
    {
      waterCategory: 'STANDARD' as const,
      capacityLiters: selectedTankerMeta?.capacityLiters ?? capacityLiters,
      variant: effectiveVariant,
      quantity,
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
      capacityLiters,
      effectiveVariant,
      quantity,
      coords,
      couponCode,
      isUrgent,
    ],
    queryFn: () =>
      api.pricing.calculateQuote({
        cityId,
        zoneId: zoneId || undefined,
        bookingType,
        waterCategory: 'STANDARD',
        items: itemsPayload,
        deliveryLocation: { type: 'Point', coordinates: coords },
        scheduledDate: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledDate : undefined,
        scheduledSlotCode: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledSlotCode : undefined,
        couponCode: couponCode.trim() || undefined,
        isUrgent,
      } as never),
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

      const noteParts: string[] = [];
      if (effectiveVariant === 'HALF') noteParts.push('Tanker Variant: Half Tanker');
      if (bookingType === BOOKING_TYPES.INSTANT && instantWindow) {
        noteParts.push(`Preferred Delivery Time: ${instantWindow}`);
      }

      const created = await api.bookings.create(
        {
          cityId,
          zoneId: zoneId || undefined,
          bookingType,
          waterCategory: 'STANDARD',
          items: itemsPayload,
          deliveryLocation: { type: 'Point', coordinates: coords },
          scheduledDate: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledDate : undefined,
          scheduledSlotCode: bookingType === BOOKING_TYPES.SCHEDULED ? scheduledSlotCode : undefined,
          couponCode: couponCode.trim() || undefined,
          isUrgent,
          notes: noteParts.length > 0 ? noteParts.join(' | ') : undefined,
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

  const aggregated = quote?.items?.reduce(
    (acc, it) => ({
      basePriceMinor: acc.basePriceMinor + it.breakdown.basePriceMinor,
      distanceChargeMinor: acc.distanceChargeMinor + it.breakdown.distanceChargeMinor,
      peakSurchargeMinor: acc.peakSurchargeMinor + it.breakdown.peakSurchargeMinor,
      platformFeeMinor: acc.platformFeeMinor + it.breakdown.platformFeeMinor,
      taxMinor: acc.taxMinor + it.breakdown.taxMinor,
      discountMinor: acc.discountMinor + it.breakdown.discountMinor,
      advancePercent: it.breakdown.advancePercent,
    }),
    {
      basePriceMinor: 0,
      distanceChargeMinor: 0,
      peakSurchargeMinor: 0,
      platformFeeMinor: 0,
      taxMinor: 0,
      discountMinor: 0,
      advancePercent: quote.items[0]?.breakdown.advancePercent ?? 20,
    }
  );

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

  const selectedSlotLabel =
    slots.find((s) => s.code === scheduledSlotCode)?.label || scheduledSlotCode || 'Select slot';

  const rawWa = (catalog?.feesSummary.whatsappNumber || '916264601696').replace(/\D/g, '');
  const whatsappDigits = rawWa === '9118001028265' ? '916264601696' : rawWa;
  const rawPhone = catalog?.feesSummary.supportPhone || '+91 6264601696';
  const supportPhone = rawPhone.includes('1800-102-8265') ? '+91 6264601696' : rawPhone;

  return (
    <div className="relative min-h-screen bg-[#F6E9C8] pb-16">
      {/* Full-page Muted Looping Background Video (Hero to Footer) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <video
          src="/gemini_generated_video_75efb7d5.mp4"
          autoPlay
          muted
          loop
          playsInline
          className="h-full w-full scale-105 object-cover blur-[1.5px]"
        />
        <div className="absolute inset-0 bg-[#F6E9C8]/65" />
      </div>

      <section className="relative z-10 border-b border-[#E5D2A4]/70 py-8 sm:py-10">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-xs font-medium text-slate-500">
            <Link to="/" className="hover:text-[#0F2752]">
              Home
            </Link>{' '}
            <span className="mx-1">/</span>
            <span className="text-slate-700">Book a tanker</span>
          </div>

          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F2752] sm:text-4xl">
            Book a Water Tanker{' '}
            <span className="relative inline-block text-[#0F2752]">
              Online
              <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
            </span>
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Quick, secure and transparent tanker booking in just 3 simple steps.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 text-[11px] font-semibold text-[#0F2752] sm:flex sm:flex-wrap sm:items-center sm:gap-3 sm:text-xs">
            <div className="flex items-center gap-2 rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] px-3 py-2 shadow-sm sm:gap-2.5 sm:px-4 sm:py-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F2752] text-[10px] font-bold text-white sm:h-6 sm:w-6 sm:text-xs">
                1
              </span>
              <span>Choose Address &amp; Size</span>
            </div>
            <span className="hidden text-[#0F2752] font-bold sm:inline">→</span>
            <div className="flex items-center gap-2 rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] px-3 py-2 shadow-sm sm:gap-2.5 sm:px-4 sm:py-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F2752] text-[10px] font-bold text-white sm:h-6 sm:w-6 sm:text-xs">
                2
              </span>
              <span>
                Pay{' '}
                <span className="rounded bg-[#EFE0B8] px-1 py-0.5 font-bold text-[#0F2752]">
                  {aggregated?.advancePercent ?? 20}%
                </span>{' '}
                Advance
              </span>
            </div>
            <span className="hidden text-[#0F2752] font-bold sm:inline">→</span>
            <div className="col-span-2 mx-auto flex w-fit items-center gap-2 rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] px-3.5 py-2 shadow-sm sm:col-span-1 sm:mx-0 sm:gap-2.5 sm:px-4 sm:py-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F2752] text-[10px] font-bold text-white sm:h-6 sm:w-6 sm:text-xs">
                3
              </span>
              <span>Live GPS Track &amp; Verify 4-Digit Gate PIN</span>
            </div>
          </div>
        </div>
      </section>

      <div className="relative z-10 mx-auto mt-8 max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Form (Hidden on mobile once Continue Booking is clicked) */}
          <div className={`space-y-6 lg:col-span-8 ${showOrderOnMobile ? 'hidden lg:block' : 'block'}`}>
            {/* 1. Location & Address */}
            <div className="rounded-2xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 p-5 shadow-sm backdrop-blur-md sm:p-7">
              <h2 className="text-lg font-bold text-[#0F2752]">1. Where should we deliver?</h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">City</label>
                    {citiesError && (
                      <button
                        type="button"
                        onClick={() => void refetchCities()}
                        className="text-[11px] font-bold text-[#0F2752] underline"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                  <select
                    value={cityId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCityId(nextId);
                      const nextCity = cities.find((c) => c.id === nextId);
                      if (nextCity?.center?.coordinates) setCoords(nextCity.center.coordinates);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white/90 px-3.5 py-2.5 text-sm text-[#0F2752] focus:border-[#0F2752] focus:outline-none"
                  >
                    {cities.length === 0 && (
                      <option value="">
                        {citiesLoading ? 'Loading cities...' : 'No active cities found'}
                      </option>
                    )}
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
                      if (z?.center?.coordinates) setCoords(z.center.coordinates);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white/90 px-3.5 py-2.5 text-sm text-[#0F2752] focus:border-[#0F2752] focus:outline-none"
                  >
                    {zones.length === 0 && (
                      <option value="">
                        {zonesLoading ? 'Loading zones...' : cityId ? 'All Zones' : 'Select city first'}
                      </option>
                    )}
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Area / Locality</label>
                  <input
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="e.g. Vaishali Nagar"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752] focus:border-[#0F2752] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] p-4">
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
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2752] shadow-sm hover:bg-slate-50"
                  >
                    <MapPin className="h-3.5 w-3.5 text-[#0F2752]" />
                    Use current GPS location
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    House / flat, building and street *
                  </label>
                  <input
                    type="text"
                    value={houseOrFlat}
                    onChange={(e) => setHouseOrFlat(e.target.value)}
                    placeholder="e.g. B-42, Emerald Heights"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Pincode</label>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="6-digit pincode"
                      maxLength={6}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Gate / Sump Instructions
                    </label>
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g. Call 10 mins before gate arrival"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                </div>

                {((catalog?.feesSummary as { urgentDispatchEnabled?: boolean } | undefined)?.urgentDispatchEnabled ?? true) && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3">
                  <div>
                    <div className="text-xs font-extrabold text-rose-900">
                      Urgent / Priority Dispatch (+₹
                      {Math.round(
                        ((catalog?.feesSummary as { urgentDispatchFeeMinor?: number } | undefined)
                          ?.urgentDispatchFeeMinor ?? 15000) / 100
                      )}
                      )
                    </div>
                    <div className="text-[11px] text-rose-700">
                      SOS priority allocation for Hospitals, Weddings &amp; Urgent needs
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isUrgent}
                    onChange={(e) => setIsUrgent(e.target.checked)}
                    className="h-4 w-4 accent-rose-600"
                  />
                </label>
                )}

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Landmark</label>
                    <input
                      type="text"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Near Main Gate"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Receiver Name</label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Full name"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">Receiver Mobile</label>
                    <input
                      type="tel"
                      value={contactMobile}
                      onChange={(e) => setContactMobile(e.target.value)}
                      placeholder="10-digit mobile"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Tanker Size, Half/Full Variant, Quantity & Delivery Time */}
            <div className="rounded-3xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 p-5 shadow-sm backdrop-blur-md sm:p-7 space-y-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#0F2752]">
                    2. Select Tanker Size, Load &amp;{' '}
                    <span className="text-[#0F2752]">Delivery Time</span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Choose the tanker capacity, number of tankers, load type and when you want the
                    delivery.
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {tankersCatalog.map((t) => {
                  const active = (selectedTankerMeta?.capacityLiters ?? capacityLiters) === t.capacityLiters;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCapacityLiters(t.capacityLiters)}
                      className={`relative overflow-hidden rounded-2xl border p-4 text-left transition ${
                        active
                          ? 'border-2 border-[#0F2752] bg-[#F6E9C8] shadow-sm'
                          : 'border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] hover:border-[#0F2752]/50'
                      }`}
                    >
                      <div className="relative z-10 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              active ? 'border-[#0F2752] bg-[#0F2752]' : 'border-slate-300 bg-white'
                            }`}
                          >
                            {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          <span className="text-base font-extrabold text-[#0F2752]">
                            {t.capacityLiters.toLocaleString('en-IN')} L
                          </span>
                        </div>
                        {t.supportsHalfTanker && (
                          <span className="rounded-full bg-[#EFE0B8] px-2 py-0.5 text-[10px] font-bold text-[#0F2752]">
                            Half / Full
                          </span>
                        )}
                      </div>
                      <div className="relative z-10 mt-1.5 pl-6 text-xs text-slate-600">
                        ETA: {t.deliveryTimeLabel}
                      </div>
                      <div className="relative z-10 mt-2 pl-6 text-base font-extrabold text-[#0F2752]">
                        {formatCurrencyMinor(t.fullTotalMinor)}
                      </div>
                      <img
                        src="/society-feat-2.jpg"
                        alt=""
                        className="pointer-events-none absolute -bottom-1 right-1 h-16 w-20 object-contain mix-blend-multiply opacity-90"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Quantity & Half/Full Row */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] p-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-[#0F2752]">Number of Tankers</span>
                  <div className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-2 py-1">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="rounded p-1 hover:bg-slate-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[20px] text-center text-sm font-bold">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(5, q + 1))}
                      className="rounded p-1 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {selectedTankerMeta?.supportsHalfTanker && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#0F2752]">Tanker Load:</span>
                    <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1">
                      <button
                        type="button"
                        onClick={() => setTankerVariant('FULL')}
                        className={`rounded-lg px-3 py-1 text-xs font-bold ${
                          effectiveVariant === 'FULL' ? 'bg-[#0F2752] text-white' : 'text-slate-600'
                        }`}
                      >
                        Full Tanker
                      </button>
                      <button
                        type="button"
                        onClick={() => setTankerVariant('HALF')}
                        className={`rounded-lg px-3 py-1 text-xs font-bold ${
                          effectiveVariant === 'HALF' ? 'bg-[#0F2752] text-white' : 'text-slate-600'
                        }`}
                      >
                        Half Tanker
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Instant vs Scheduled */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700">Delivery Timing</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setBookingType(BOOKING_TYPES.INSTANT)}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                      bookingType === BOOKING_TYPES.INSTANT
                        ? 'border-[#0F2752] bg-[#EFE0B8]/60 text-[#0F2752]'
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
                        ? 'border-[#0F2752] bg-[#EFE0B8]/60 text-[#0F2752]'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    Scheduled Slot
                  </button>
                </div>
              </div>

              {bookingType === BOOKING_TYPES.INSTANT ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Preferred Delivery Time Window (Configured in Admin)
                  </label>
                  <select
                    value={instantWindow}
                    onChange={(e) => setInstantWindow(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F2752]"
                  >
                    {(catalog?.instantDeliveryWindows ?? ['ASAP (Within 30 - 45 mins)']).map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid gap-4 rounded-xl border border-slate-200 bg-[#F6E9C8] p-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Delivery Date
                    </label>
                    <input
                      type="date"
                      value={scheduledDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Available Time Slots
                    </label>
                    <select
                      value={scheduledSlotCode}
                      onChange={(e) => setScheduledSlotCode(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F2752]"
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

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Tag className="h-3.5 w-3.5 text-[#0F2752]" />
                  Promo / Coupon Code (optional)
                </label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Enter coupon code e.g. PURE100"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase text-[#0F2752] sm:max-w-xs"
                />
              </div>
            </div>

            {/* Mobile-only Continue Booking Button */}
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => {
                  if (!houseOrFlat.trim()) {
                    setErrorMsg('Please enter House / Flat, building and street before continuing.');
                    return;
                  }
                  setErrorMsg('');
                  setShowOrderOnMobile(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-full rounded-xl bg-[#0F2752] py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-[#0B2239]"
              >
                Continue Booking →
              </button>
              {errorMsg && (
                <p className="mt-2 text-center text-xs font-semibold text-rose-700">{errorMsg}</p>
              )}
            </div>
          </div>

          {/* Right Order Summary (Shown on mobile only after Continue Booking) */}
          <div className={`lg:col-span-4 ${showOrderOnMobile ? 'block' : 'hidden lg:block'}`}>
            <div className="mb-3 lg:hidden">
              <button
                type="button"
                onClick={() => setShowOrderOnMobile(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D2A4] bg-white/90 px-3 py-1.5 text-xs font-bold text-[#0F2752]"
              >
                ← Edit Booking Details
              </button>
            </div>
            <div className="space-y-4 lg:sticky lg:top-24">
              <div className="rounded-2xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 p-6 shadow-sm backdrop-blur-md">
                <h2 className="text-lg font-bold text-[#0F2752]">Your order</h2>

                <div className="mt-4 space-y-2.5 border-b border-slate-100 pb-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Tanker</span>
                    <span className="font-semibold text-[#0F2752]">
                      {quantity}x {(selectedTankerMeta?.capacityLiters ?? capacityLiters).toLocaleString('en-IN')} L (
                      {effectiveVariant === 'HALF' ? 'Half' : 'Full'})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Deliver to</span>
                    <span className="text-right font-semibold text-[#0F2752]">
                      {[locality.trim(), selectedZone?.name, selectedCity?.name]
                        .filter(Boolean)
                        .join(', ') || 'Select city & zone'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">When</span>
                    <span className="font-semibold text-[#0F2752]">
                      {bookingType === BOOKING_TYPES.INSTANT
                        ? instantWindow || 'Instant dispatch'
                        : `${scheduledDate} · ${selectedSlotLabel}`}
                    </span>
                  </div>
                </div>

                <div className="mt-4">
                  {quoteLoading ? (
                    <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-[#0F2752]" />
                      Calculating live pricing...
                    </div>
                  ) : quoteError ? (
                    <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                      {quoteError instanceof Error
                        ? quoteError.message
                        : 'Location is outside active service geofence.'}
                    </div>
                  ) : quote && aggregated ? (
                    <div className="space-y-2 text-xs text-slate-600">
                      <div className="flex justify-between">
                        <span>Tanker Base Charge ({quantity}x)</span>
                        <span>{formatCurrencyMinor(aggregated.basePriceMinor)}</span>
                      </div>
                      {aggregated.distanceChargeMinor > 0 && (
                        <div className="flex justify-between">
                          <span>Delivery &amp; Distance Charge</span>
                          <span>{formatCurrencyMinor(aggregated.distanceChargeMinor)}</span>
                        </div>
                      )}
                      {aggregated.peakSurchargeMinor > 0 && (
                        <div className="flex justify-between text-amber-700 font-semibold">
                          <span>Peak Hour Surcharge</span>
                          <span>{formatCurrencyMinor(aggregated.peakSurchargeMinor)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>Platform Fee</span>
                        <span>{formatCurrencyMinor(aggregated.platformFeeMinor)}</span>
                      </div>
                      {aggregated.taxMinor > 0 && (
                        <div className="flex justify-between">
                          <span>Taxes &amp; GST</span>
                          <span>{formatCurrencyMinor(aggregated.taxMinor)}</span>
                        </div>
                      )}
                      {aggregated.discountMinor > 0 && (
                        <div className="flex justify-between font-bold text-[#0F2752]">
                          <span>Coupon Discount</span>
                          <span>-{formatCurrencyMinor(aggregated.discountMinor)}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-[#0F2752]">
                        <span>Total</span>
                        <span>{formatCurrencyMinor(quote.totalMinor)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-[#0F2752]">
                        <span>Pay Advance Now ({aggregated.advancePercent}%)</span>
                        <span>{formatCurrencyMinor(quote.advanceAmountMinor)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>Remaining on Delivery (UPI / Cash)</span>
                        <span>{formatCurrencyMinor(quote.remainingAmountMinor)}</span>
                      </div>
                    </div>
                  ) : null}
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
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2752] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#008681] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {createBookingMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Droplets className="h-4 w-4" />
                    )}
                    {user ? 'Confirm & Pay Advance' : 'Login & Book Tanker'}
                  </button>

                  <a
                    href={`https://wa.me/${whatsappDigits}?text=Hi%20TankerSeva%2C%20please%20help%20me%20book%20a%20water%20tanker`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Book on WhatsApp instead
                  </a>

                  <p className="text-center text-xs text-slate-500">
                    Or call{' '}
                    <a href={`tel:${supportPhone.replace(/\s+/g, '')}`} className="font-semibold text-[#0F2752]">
                      {supportPhone}
                    </a>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 p-5 shadow-sm backdrop-blur-md">
                <ul className="space-y-2.5 text-xs text-slate-600">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2752]" />
                    <span>Cancelling is free until a tanker is assigned to your booking</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2752]" />
                    <span>Pay {aggregated?.advancePercent ?? 20}% advance online; balance by UPI or cash</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2752]" />
                    <span>Verify delivery with your permanent 4-digit customer Gate PIN</span>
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
