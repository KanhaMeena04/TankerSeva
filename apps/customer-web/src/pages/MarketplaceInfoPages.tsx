import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarClock,
  Check,
  Clock,
  FileText,
  Headphones,
  Landmark,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sun,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatCurrencyMinor, type TankerCatalogItemDTO } from '@tankerseva/shared-types';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

function computeEstimatedTotalMinor(
  item: TankerCatalogItemDTO,
  variant: 'FULL' | 'HALF',
  distanceKm: number
) {
  const baseMinor =
    variant === 'HALF' && item.supportsHalfTanker && item.halfBasePriceMinor
      ? item.halfBasePriceMinor
      : item.fullBasePriceMinor;
  const billableKm = Math.max(0, Math.ceil(distanceKm - item.freeDistanceKm));
  const deliveryDistMinor = (item.deliveryChargeMinor ?? 0) + billableKm * item.perKmChargeMinor;
  const multPeak =
    item.peakMultiplier > 1 ? Math.round((baseMinor + deliveryDistMinor) * (item.peakMultiplier - 1)) : 0;
  const flatPeak = item.isPeakHoursActive ? item.peakHourChargeMinor : 0;
  const peakMinor = multPeak + flatPeak;
  const subtotal =
    baseMinor + deliveryDistMinor + peakMinor + item.platformFeeMinor + (item.otherChargesMinor ?? 0);
  const taxMinor = Math.round((subtotal * item.taxPercent) / 100);
  return {
    baseMinor,
    deliveryDistMinor,
    peakMinor,
    platformFeeMinor: item.platformFeeMinor,
    taxMinor,
    totalMinor: subtotal + taxMinor,
    billableKm,
  };
}

export function PricingShowcasePage() {
  const [cityId, setCityId] = useState<string>('');
  const [variantByCap, setVariantByCap] = useState<Record<number, 'FULL' | 'HALF'>>({});
  const [calcCap, setCalcCap] = useState<number>(6000);
  const [calcVariant, setCalcVariant] = useState<'FULL' | 'HALF'>('FULL');
  const [calcDistanceKm, setCalcDistanceKm] = useState<number>(8);

  const { data: citiesRes } = useQuery({
    queryKey: ['pricing-cities'],
    queryFn: () => api.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) {
      setCityId(cities[0].id);
    }
  }, [cities, cityId]);

  const { data: catalogRes, isLoading } = useQuery({
    queryKey: ['pricing-catalog', cityId],
    enabled: Boolean(cityId),
    queryFn: () => api.pricing.getCatalog({ cityId }),
  });

  const catalog = catalogRes?.data;
  const tankers = catalog?.tankers ?? [];

  useEffect(() => {
    if (tankers.length > 0 && !tankers.some((t) => t.capacityLiters === calcCap)) {
      setCalcCap(tankers[0].capacityLiters);
    }
  }, [tankers, calcCap]);

  const selectedCalcTanker = tankers.find((t) => t.capacityLiters === calcCap) ?? tankers[0];
  const effectiveCalcVariant =
    selectedCalcTanker?.supportsHalfTanker && calcVariant === 'HALF' ? 'HALF' : 'FULL';
  const calcBreakdown = selectedCalcTanker
    ? computeEstimatedTotalMinor(selectedCalcTanker, effectiveCalcVariant, calcDistanceKm)
    : null;

  return (
    <div className="bg-[#F2FAFD] pb-16">
      {/* Header Band */}
      <section className="border-b border-[#D9E8EF] bg-white py-12 text-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#123456] sm:text-5xl">
            Transparent Water Tanker Pricing
          </h1>
          <p className="mt-4 text-sm text-slate-600 sm:text-base">
            Live prices, Half &amp; Full tanker options, delivery time, platform fee, peak hour
            charges &amp; GST fetched directly from Admin Panel for{' '}
            <strong>{catalog?.city.name || 'your city'}</strong>.
          </p>

          {cities.length > 0 && (
            <div className="mt-7 flex justify-center">
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="rounded-xl border border-[#D9E8EF] bg-[#F2FAFD] px-5 py-2.5 text-sm font-semibold text-[#123456] shadow-sm focus:border-[#0878C9] focus:outline-none"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.state})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Tanker Catalog Cards */}
      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="rounded-2xl border border-[#D9E8EF] bg-white p-10 text-center text-sm text-slate-500">
            Loading live tanker pricing from database...
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-3">
            {tankers.map((t) => {
              const activeVar =
                t.supportsHalfTanker && variantByCap[t.capacityLiters] === 'HALF' ? 'HALF' : 'FULL';
              const shownPrice =
                activeVar === 'HALF' && t.halfTotalMinor !== undefined
                  ? t.halfTotalMinor
                  : t.fullTotalMinor;
              const isHighlighted = t.capacityLiters === 6000;

              return (
                <div
                  key={t.id}
                  className={`relative flex flex-col justify-between rounded-2xl bg-white p-6 ${
                    isHighlighted
                      ? 'border-2 border-[#0878C9] shadow-md'
                      : 'border border-[#D9E8EF] shadow-sm'
                  }`}
                >
                  {t.badge && (
                    <span className="absolute -top-3 left-5 rounded-full bg-[#009F9A] px-3 py-0.5 text-xs font-bold text-white">
                      {t.badge}
                    </span>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#0878C9]">
                        {t.capacityLiters.toLocaleString('en-IN')} L ({t.capacityLiters / 1000} KL)
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                        <Clock className="h-3.5 w-3.5 text-[#0878C9]" /> {t.deliveryTimeLabel}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-lg font-extrabold text-[#123456]">{t.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{t.subtitle}</p>

                    {t.supportsHalfTanker && (
                      <div className="mt-4 inline-flex rounded-xl border border-[#D9E8EF] bg-[#F2FAFD] p-1">
                        <button
                          type="button"
                          onClick={() =>
                            setVariantByCap((prev) => ({ ...prev, [t.capacityLiters]: 'FULL' }))
                          }
                          className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                            activeVar === 'FULL'
                              ? 'bg-[#0878C9] text-white'
                              : 'text-slate-600'
                          }`}
                        >
                          Full Tanker
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setVariantByCap((prev) => ({ ...prev, [t.capacityLiters]: 'HALF' }))
                          }
                          className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                            activeVar === 'HALF'
                              ? 'bg-[#0878C9] text-white'
                              : 'text-slate-600'
                          }`}
                        >
                          Half Tanker
                        </button>
                      </div>
                    )}

                    <p className="mt-4 text-4xl font-extrabold tracking-tight text-[#123456]">
                      {formatCurrencyMinor(shownPrice)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeVar === 'HALF' ? 'Half Load' : 'Full Load'} · incl. platform fee &amp;{' '}
                      {t.taxPercent}% GST
                    </p>

                    <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#009F9A]" />
                        Free base radius up to {t.freeDistanceKm} km (then{' '}
                        {formatCurrencyMinor(t.perKmChargeMinor)}/km)
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#009F9A]" />
                        Platform fee: {formatCurrencyMinor(t.platformFeeMinor)} · Advance:{' '}
                        {t.instantAdvancePercent}%
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-[#009F9A]" />
                        {t.isPeakHoursActive
                          ? `Peak charge active: +${formatCurrencyMinor(t.peakHourChargeMinor)}`
                          : `Peak window (${t.peakHoursLabel || 'Standard hours'}): ${t.peakMultiplier}x`}
                      </li>
                    </ul>
                  </div>

                  <Link
                    to={`/book?capacity=${t.capacityLiters}&variant=${activeVar}&cityId=${cityId}`}
                    className={`mt-6 block w-full rounded-xl py-2.5 text-center text-sm font-bold transition ${
                      isHighlighted
                        ? 'bg-[#009F9A] text-white hover:bg-[#008681]'
                        : 'border border-[#0878C9] text-[#0878C9] hover:bg-[#F2FAFD]'
                    }`}
                  >
                    Book {t.capacityLiters.toLocaleString('en-IN')} L ({activeVar === 'HALF' ? 'Half' : 'Full'})
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {/* All Prices at a Glance Table */}
        <div className="mt-10 rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#123456]">All live tanker rates at a glance</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">Tanker size</th>
                  <th className="py-3 pr-4">Full Tanker (incl. GST)</th>
                  <th className="py-3 pr-4">Half Tanker (incl. GST)</th>
                  <th className="py-3 pr-4">Delivery ETA</th>
                  <th className="py-3 pr-4">Platform Fee &amp; Extra Km</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tankers.map((t) => (
                  <tr key={t.id}>
                    <td className="py-3.5 pr-4 font-bold text-[#123456]">
                      {t.capacityLiters.toLocaleString('en-IN')} L
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-slate-800">
                      {formatCurrencyMinor(t.fullTotalMinor)}
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-[#0878C9]">
                      {t.supportsHalfTanker && t.halfTotalMinor !== undefined
                        ? formatCurrencyMinor(t.halfTotalMinor)
                        : 'Full Only'}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">{t.deliveryTimeLabel}</td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600">
                      {formatCurrencyMinor(t.platformFeeMinor)} fee ·{' '}
                      {formatCurrencyMinor(t.perKmChargeMinor)}/km (&gt;{t.freeDistanceKm}km)
                    </td>
                    <td className="py-3.5 text-right">
                      <Link
                        to={`/book?capacity=${t.capacityLiters}&cityId=${cityId}`}
                        className="inline-block rounded-lg bg-[#009F9A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#008681]"
                      >
                        Book
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Distance + Peak Hour Price Calculator */}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D8F5F0] text-[#009F9A]">
                <Navigation className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-[#123456]">Live Price &amp; Distance Calculator</h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Calculates exact live price using {catalog?.city.name || 'city'} Admin Pricing Rules
              including base price, distance charge, peak hour surcharge, platform fee, and{' '}
              {catalog?.feesSummary.taxPercent ?? 18}% GST.
            </p>

            <div className="mt-5 rounded-xl bg-[#F2FAFD] p-5 border border-[#D9E8EF]">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tanker Size</label>
                  <select
                    value={calcCap}
                    onChange={(e) => {
                      const nextCap = Number(e.target.value);
                      setCalcCap(nextCap);
                      if (nextCap < 6000) setCalcVariant('FULL');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#123456]"
                  >
                    {tankers.map((t) => (
                      <option key={t.id} value={t.capacityLiters}>
                        {t.capacityLiters.toLocaleString('en-IN')} L
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Load Variant</label>
                  <select
                    value={effectiveCalcVariant}
                    disabled={!selectedCalcTanker?.supportsHalfTanker}
                    onChange={(e) => setCalcVariant(e.target.value as 'FULL' | 'HALF')}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#123456] disabled:bg-slate-100"
                  >
                    <option value="FULL">Full Tanker</option>
                    {selectedCalcTanker?.supportsHalfTanker && (
                      <option value="HALF">Half Tanker</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Distance (km)</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={calcDistanceKm}
                    onChange={(e) => setCalcDistanceKm(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#123456]"
                  />
                </div>
              </div>

              {calcBreakdown && (
                <div className="mt-4 space-y-1">
                  <p className="text-3xl font-extrabold text-[#123456]">
                    {formatCurrencyMinor(calcBreakdown.totalMinor)}
                  </p>
                  <p className="text-xs text-slate-600">
                    Base {formatCurrencyMinor(calcBreakdown.baseMinor)} + Delivery/Dist{' '}
                    {formatCurrencyMinor(calcBreakdown.deliveryDistMinor)} + Peak{' '}
                    {formatCurrencyMinor(calcBreakdown.peakMinor)} + Platform Fee{' '}
                    {formatCurrencyMinor(calcBreakdown.platformFeeMinor)} + GST{' '}
                    {formatCurrencyMinor(calcBreakdown.taxMinor)}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Sun className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-[#123456]">Peak hour &amp; surge rules</h3>
              </div>
              <p className="mt-3 text-sm text-slate-600">
                Active peak schedule: <strong>{catalog?.feesSummary.peakHoursLabel}</strong>.
                Any peak multiplier or peak flat surcharge configured in the Admin Panel appears
                transparently in your quote before advance payment.
              </p>
            </div>

            <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D8F5F0] text-[#009F9A]">
                  <RefreshCw className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-[#123456]">Advance &amp; refund policy</h3>
              </div>
              <p className="mt-3 text-sm text-slate-600">
                Instant bookings require <strong>{catalog?.feesSummary.instantAdvancePercent ?? 20}%</strong>{' '}
                advance and Scheduled bookings require{' '}
                <strong>{catalog?.feesSummary.scheduledAdvancePercent ?? 50}%</strong> advance. Free
                cancellation prior to tanker assignment.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

const FEATURE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  repeat: RefreshCw,
  layers: Truck,
  file: FileText,
  sun: Sun,
  shield: ShieldCheck,
  headphones: Headphones,
};

export function SocietiesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [cityId, setCityId] = useState<string>('');
  const [deliveriesPerWeek, setDeliveriesPerWeek] = useState<number>(3);
  const [tankerSize, setTankerSize] = useState<number>(10000);
  const [tankersPerDelivery, setTankersPerDelivery] = useState<number>(2);
  const [preferredTimeWindow, setPreferredTimeWindow] = useState<string>('');

  // Priority Society Request Form States
  const [societyName, setSocietyName] = useState('');
  const [registrationOrGstin, setRegistrationOrGstin] = useState('');
  const [totalFlatsOrUnits, setTotalFlatsOrUnits] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [localityName, setLocalityName] = useState('');
  const [pincode, setPincode] = useState('');
  const [gateInstructions, setGateInstructions] = useState('');
  const [authorisedPersonName, setAuthorisedPersonName] = useState(user?.name ?? '');
  const [authorisedDesignation, setAuthorisedDesignation] = useState('Secretary / Facility Manager');
  const [authorisedPersonMobile, setAuthorisedPersonMobile] = useState(
    (user?.mobile ?? '').replace(/^\+91/, '')
  );
  const [contactPersonName, setContactPersonName] = useState('');
  const [contactPersonMobile, setContactPersonMobile] = useState('');
  const [notes, setNotes] = useState('');
  const [submitMsg, setSubmitMsg] = useState('');
  const [submitError, setSubmitError] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['society-cities'],
    queryFn: () => api.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) setCityId(cities[0].id);
  }, [cities, cityId]);

  const { data: programRes } = useQuery({
    queryKey: ['public-society-program', cityId],
    queryFn: () => api.societies.getProgram(cityId || undefined),
  });
  const program = programRes?.data;

  const { data: myPlansRes } = useQuery({
    queryKey: ['web-my-society-plans'],
    queryFn: () => api.societies.listMine(),
    enabled: Boolean(user),
  });
  const myPlans = myPlansRes?.data ?? [];

  useEffect(() => {
    if (program && !preferredTimeWindow && program.timeWindows.length > 0) {
      setPreferredTimeWindow(program.timeWindows[0]);
    }
    if (program && program.allowedCapacitiesLiters.length > 0 && !program.allowedCapacitiesLiters.includes(tankerSize)) {
      setTankerSize(program.allowedCapacitiesLiters[program.allowedCapacitiesLiters.length - 1]);
    }
  }, [program, preferredTimeWindow, tankerSize]);

  const liveRateEntry = program?.liveRatesByCapacity?.[String(tankerSize)];
  const unitPriceMinor = liveRateEntry?.discountedUnitMinor ?? 0;
  const standardUnitMinor = liveRateEntry?.standardUnitMinor ?? 0;
  const monthlyTrips = deliveriesPerWeek * 4 * tankersPerDelivery;
  const monthlyEstimateMinor = monthlyTrips * unitPriceMinor;

  const submitMutation = useMutation({
    mutationFn: async () => {
      setSubmitMsg('');
      setSubmitError('');
      if (!user) {
        navigate('/login?redirect=/societies');
        throw new Error('Please sign in first to submit a Priority Society Plan request.');
      }
      const fmtPhone = (raw: string) => {
        const digits = raw.replace(/\D/g, '');
        if (digits.length < 10) throw new Error('Enter a valid 10-digit mobile number');
        return digits.length === 10 ? `+91${digits}` : `+${digits}`;
      };
      return api.societies.createRequest({
        cityId,
        societyName: societyName.trim(),
        registrationOrGstin: registrationOrGstin.trim() || undefined,
        totalFlatsOrUnits: totalFlatsOrUnits ? Number(totalFlatsOrUnits) : undefined,
        fullAddress: fullAddress.trim(),
        localityName: localityName.trim() || undefined,
        pincode: pincode.trim() || undefined,
        gateInstructions: gateInstructions.trim() || undefined,
        authorisedPersonName: authorisedPersonName.trim(),
        authorisedDesignation: authorisedDesignation.trim() || undefined,
        authorisedPersonMobile: fmtPhone(authorisedPersonMobile),
        contactPersonName: contactPersonName.trim(),
        contactPersonMobile: fmtPhone(contactPersonMobile),
        deliveriesPerWeek,
        capacityLiters: tankerSize,
        tankersPerDelivery,
        preferredTimeWindow: preferredTimeWindow || 'Morning (9:00 AM - 12:00 PM)',
        estimatedMonthlyMinor: monthlyEstimateMinor,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: (res) => {
      setSubmitMsg(
        `Priority Society Plan #${res.data.requestCode} submitted for Admin approval! It is held in Admin queue and NOT broadcast to open suppliers.`
      );
      setSocietyName('');
      setFullAddress('');
      setNotes('');
      void queryClient.invalidateQueries({ queryKey: ['web-my-society-plans'] });
    },
    onError: (err: Error) => {
      setSubmitError(err.message || 'Could not submit society request');
    },
  });

  return (
    <div className="bg-[#F2FAFD] pb-16">
      <section className="border-b border-[#D9E8EF] bg-white py-12 text-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D8F5F0] px-3.5 py-1 text-xs font-bold text-[#009F9A]">
            <Building2 className="h-3.5 w-3.5" />
            {program?.heroBadge || 'Apartments, Gated Communities & Associations'}
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#123456] sm:text-5xl">
            {program?.heroTitle || 'Built for facility managers & societies'}
          </h1>
          <p className="mt-4 text-sm text-slate-600 sm:text-base">
            {program?.heroSubtitle ||
              'Reliable bulk water supply with verified tankers, priority scheduled slots, and monthly GST billing.'}
          </p>
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Admin Approval Policy Notice */}
        {program && (
          <div className="rounded-2xl border border-[#0878C9]/25 bg-white p-6 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#0878C9]" />
              <div>
                <h2 className="text-base font-bold text-[#123456]">{program.approvalPolicyTitle}</h2>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  {program.approvalPolicyDescription}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Society Features */}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {(program?.features ?? []).map((f) => {
            const Icon = FEATURE_ICON_MAP[f.icon] || ShieldCheck;
            return (
              <div key={f.title} className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D8F5F0] text-[#009F9A]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#123456]">{f.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{f.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Pre-Configured Society Bulk Packages from Admin Panel */}
        {(program?.packages?.length ?? 0) > 0 && (
          <div>
            <h2 className="text-2xl font-extrabold text-[#123456]">
              Society Contract Plans ({program?.societyDiscountPercent ?? 10}% Priority Savings)
            </h2>
            <div className="mt-5 grid gap-6 md:grid-cols-3">
              {program!.packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      {pkg.badge && (
                        <span className="rounded-full bg-[#009F9A] px-2.5 py-0.5 text-[11px] font-bold text-white">
                          {pkg.badge}
                        </span>
                      )}
                      <span className="text-xs font-bold text-[#0878C9]">
                        {pkg.discountPercent}% OFF
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-[#123456]">{pkg.name}</h3>
                    <p className="text-xs font-medium text-slate-500">{pkg.recommendedFor}</p>
                    <p className="mt-2 text-xs text-slate-600">{pkg.description}</p>
                    <p className="mt-4 text-2xl font-extrabold text-[#123456]">
                      {pkg.estimatedMonthlyMinor
                        ? formatCurrencyMinor(pkg.estimatedMonthlyMinor)
                        : '--'}
                      <span className="text-xs font-normal text-slate-500"> /month est.</span>
                    </p>
                    <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      {pkg.highlights.map((h) => (
                        <li key={h} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-[#009F9A]" /> {h}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setTankerSize(pkg.capacityLiters);
                      setDeliveriesPerWeek(pkg.deliveriesPerWeek);
                      setTankersPerDelivery(pkg.tankersPerDelivery);
                      document.getElementById('society-estimator')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="mt-5 w-full rounded-xl border border-[#0878C9] py-2 text-xs font-bold text-[#0878C9] hover:bg-[#F2FAFD]"
                  >
                    Use This Plan in Estimator →
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Monthly Estimator + Request Form */}
        <div
          id="society-estimator"
          className="rounded-3xl border border-[#D9E8EF] bg-white p-6 shadow-sm sm:p-10"
        >
          <div className="grid items-start gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <h2 className="text-2xl font-extrabold text-[#123456] sm:text-3xl">
                Estimate &amp; Apply for Priority Society Supply
              </h2>
              <p className="text-sm text-slate-600">
                Rates pull live from your selected city&apos;s Admin pricing rules with{' '}
                <strong>{program?.societyDiscountPercent ?? 10}% society contract discount</strong>.
              </p>

              <ol className="space-y-3 text-sm text-slate-700">
                {(program?.workflowSteps ?? []).map((step) => (
                  <li key={step.stepNumber} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0878C9] text-xs font-bold text-white">
                      {step.stepNumber}
                    </span>
                    <div>
                      <div className="font-bold text-[#123456]">{step.title}</div>
                      <div className="text-xs text-slate-600">{step.description}</div>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="rounded-2xl bg-[#F2FAFD] p-5 border border-[#D9E8EF]">
                <div className="text-xs font-semibold text-slate-600">
                  Live Monthly Estimate ({monthlyTrips} tankers/month)
                </div>
                <div className="mt-1 text-3xl font-extrabold text-[#123456]">
                  {formatCurrencyMinor(monthlyEstimateMinor)}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  Per tanker: {formatCurrencyMinor(unitPriceMinor)}{' '}
                  {standardUnitMinor > unitPriceMinor && (
                    <span className="line-through text-slate-400">
                      {formatCurrencyMinor(standardUnitMinor)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <Link
                  to={`/book?type=INSTANT&capacity=${tankerSize}${cityId ? `&cityId=${cityId}` : ''}`}
                  className="flex-1 rounded-xl border border-[#0878C9] py-2.5 text-center text-xs font-bold text-[#0878C9]"
                >
                  Book Single Instant
                </Link>
                <Link
                  to={`/book?type=SCHEDULED&capacity=${tankerSize}${cityId ? `&cityId=${cityId}` : ''}`}
                  className="flex-1 rounded-xl border border-[#009F9A] py-2.5 text-center text-xs font-bold text-[#009F9A]"
                >
                  Schedule Single Slot
                </Link>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitMutation.mutate();
              }}
              className="rounded-2xl border border-[#D9E8EF] bg-[#F2FAFD]/60 p-6 lg:col-span-7 space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">City</label>
                  <select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tanker Size</label>
                  <select
                    value={tankerSize}
                    onChange={(e) => setTankerSize(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {(program?.allowedCapacitiesLiters ?? [3000, 6000, 10000]).map((cap) => (
                      <option key={cap} value={cap}>
                        {cap.toLocaleString('en-IN')} L ({cap / 1000} KL)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">Deliveries per week</p>
                <div className="mt-1.5 grid grid-cols-7 gap-2">
                  {(program?.deliveriesPerWeekOptions ?? [1, 2, 3, 4, 5, 6, 7]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDeliveriesPerWeek(d)}
                      className={`rounded-xl border py-2 text-xs font-bold ${
                        deliveriesPerWeek === d
                          ? 'border-[#0878C9] bg-[#0878C9] text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {d}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tankers per delivery slot
                  </label>
                  <select
                    value={tankersPerDelivery}
                    onChange={(e) => setTankersPerDelivery(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {(program?.tankersPerDeliveryOptions ?? [1, 2, 3, 4, 5]).map((n) => (
                      <option key={n} value={n}>
                        {n} Tanker{n > 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Preferred Time Window
                  </label>
                  <select
                    value={preferredTimeWindow}
                    onChange={(e) => setPreferredTimeWindow(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {(program?.timeWindows ?? []).map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 border-t border-slate-200 pt-4">
                <input
                  required
                  placeholder="Society / Apartment Name *"
                  value={societyName}
                  onChange={(e) => setSocietyName(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  placeholder="Registration / GSTIN (Optional)"
                  value={registrationOrGstin}
                  onChange={(e) => setRegistrationOrGstin(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  placeholder="Total Flats / Units"
                  value={totalFlatsOrUnits}
                  onChange={(e) => setTotalFlatsOrUnits(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  placeholder="Locality / Area"
                  value={localityName}
                  onChange={(e) => setLocalityName(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Complete Society Address *"
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  placeholder="Pincode"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  placeholder="Gate / Sump Access Instructions"
                  value={gateInstructions}
                  onChange={(e) => setGateInstructions(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Authorised Person Name *"
                  value={authorisedPersonName}
                  onChange={(e) => setAuthorisedPersonName(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Authorised Mobile *"
                  value={authorisedPersonMobile}
                  onChange={(e) => setAuthorisedPersonMobile(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Site Contact Name *"
                  value={contactPersonName}
                  onChange={(e) => setContactPersonName(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Site Contact Mobile *"
                  value={contactPersonMobile}
                  onChange={(e) => setContactPersonMobile(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>

              <textarea
                rows={2}
                placeholder="Additional notes (sump capacity, billing preferences...)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />

              {submitMsg && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
                  {submitMsg}
                </div>
              )}
              {submitError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-700">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitMutation.isPending}
                className="w-full rounded-xl bg-[#009F9A] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#008681]"
              >
                {submitMutation.isPending
                  ? 'Submitting to Admin...'
                  : user
                    ? 'Submit Priority Society Plan for Admin Approval'
                    : 'Login & Submit Society Plan Request'}
              </button>
            </form>
          </div>
        </div>

        {/* Customer's Submitted Society Plans */}
        {myPlans.length > 0 && (
          <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm space-y-3">
            <h3 className="text-lg font-bold text-[#123456]">Your Submitted Society Requests</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {myPlans.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-200 p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#0878C9]">#{p.requestCode}</span>
                    <span className="rounded-full bg-[#D8F5F0] px-2.5 py-0.5 font-bold text-[#009F9A]">
                      {p.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-[#123456]">{p.societyName}</div>
                  <div className="text-slate-600">
                    {p.capacityLiters.toLocaleString('en-IN')} L · {p.deliveriesPerWeek}x/wk ·{' '}
                    {formatCurrencyMinor(p.estimatedMonthlyMinor)}/mo
                  </div>
                  {p.adminReviewNotes && (
                    <div className="mt-1 rounded bg-slate-50 p-2 text-slate-700">
                      Admin: {p.adminReviewNotes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function SuppliersLandingPage() {
  const benefits = [
    {
      icon: MapPin,
      title: 'Steady orders near your base',
      desc: 'Orders come from homes and societies in your active service zones, matched directly to your idle tankers.',
    },
    {
      icon: Landmark,
      title: 'Fixed prices, no bargaining',
      desc: 'The customer has already agreed to the transparent price and paid advance. Your driver just delivers.',
    },
    {
      icon: ShieldCheck,
      title: 'Paid every night',
      desc: 'Automated settlement runs at 9 PM to your bank. Cash your drivers collect at the gate is reconciled automatically.',
    },
  ];

  return (
    <div className="bg-white pb-16">
      <section className="bg-[#123456] py-16 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <span className="inline-block rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-[#25BCEB]">
              For water tanker suppliers
            </span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              More trips for your tankers. Less running around.
            </h1>
            <p className="mt-4 max-w-xl text-base text-slate-300">
              Get orders from homes and societies near your base, assign your own 3,000 L, 6,000 L,
              and 10,000 L tankers and drivers, and get paid every night — all from the TankerSeva
              Partner App.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/contact"
                className="rounded-xl bg-[#009F9A] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#008681]"
              >
                Register as a supplier
              </Link>
              <a
                href="tel:+9118001028265"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/70 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                <PhoneCall className="h-4 w-4 text-[#25BCEB]" />
                Call our partner team
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="mx-auto max-w-xs rounded-3xl border border-slate-700 bg-slate-900/90 p-5 shadow-2xl">
              <p className="text-[11px] font-medium text-slate-400">Supplier Mode</p>
              <p className="text-sm font-bold text-white">Your business</p>
              <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Accepting orders
              </div>

              <div className="mt-4 rounded-2xl bg-white p-4 text-[#123456]">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-slate-100 bg-[#F2FAFD] p-2.5">
                    <p className="text-[10px] text-slate-500">Trips today</p>
                    <p className="text-sm font-bold text-[#123456]">4 active</p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-[#F2FAFD] p-2.5">
                    <p className="text-[10px] text-slate-500">Daily payout</p>
                    <p className="text-sm font-bold text-[#009F9A]">9 PM Auto</p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50/40 p-3">
                  <p className="text-[10px] font-bold uppercase text-amber-700">New request</p>
                  <p className="mt-0.5 text-sm font-bold text-[#123456]">
                    Water Tanker · your zone
                  </p>
                  <p className="text-xs text-slate-500">10 KL Full · Advance confirmed</p>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F2FAFD] p-3">
                  <div>
                    <p className="text-xs font-bold text-[#123456]">Your tanker</p>
                    <p className="text-[11px] text-slate-500">One active trip per driver</p>
                  </div>
                  <span className="rounded-full bg-[#D9E8EF] px-2.5 py-1 text-[11px] font-semibold text-[#0878C9]">
                    On the way
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-14 max-w-6xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-extrabold text-[#123456] sm:text-3xl">
          Why suppliers join TankerSeva
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {benefits.map((b) => {
            const Icon = b.icon;
            return (
              <div key={b.title} className="rounded-2xl border border-[#D9E8EF] bg-[#F2FAFD] p-6">
                <Icon className="h-6 w-6 text-[#0878C9]" />
                <h3 className="mt-4 text-base font-bold text-[#123456]">{b.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{b.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
