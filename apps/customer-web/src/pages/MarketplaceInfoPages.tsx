import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Clock,
  FileText,
  Landmark,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sun,
  Truck,
  ArrowRight
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatCurrencyMinor, type TankerCatalogItemDTO } from '@tankerseva/shared-types';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';
import { WhoWeServeSection } from '../components/WhoWeServeSection';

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
  const [showMobileCalc, setShowMobileCalc] = useState(false);
  const plansScrollRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    const el = plansScrollRef.current;
    if (!el) return;
    const timer = window.setInterval(() => {
      if (window.innerWidth >= 768) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;
      if (el.scrollLeft + 24 >= maxScroll) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: Math.round(el.clientWidth * 0.85), behavior: 'smooth' });
      }
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);

  const selectedCalcTanker = tankers.find((t) => t.capacityLiters === calcCap) ?? tankers[0];
  const effectiveCalcVariant =
    selectedCalcTanker?.supportsHalfTanker && calcVariant === 'HALF' ? 'HALF' : 'FULL';
  const calcBreakdown = selectedCalcTanker
    ? computeEstimatedTotalMinor(selectedCalcTanker, effectiveCalcVariant, calcDistanceKm)
    : null;

  return (
    <div className="bg-[#F6E9C8] pb-16">
      {/* Header Band */}
      <section className="relative overflow-hidden border-b border-[#E5D2A4] bg-[#F6E9C8] py-12 text-center">
        {/* Full-width panoramic background image anchored to bottom so tanker & tower are fully visible */}
        <img
          src="/pricing-hero.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F6E9C8]/20 via-white/85 to-[#F6E9C8]/20" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-white/80 to-transparent" />

        <div className="relative mx-auto max-w-4xl px-4 sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F2752]/20 bg-[#EFE0B8] px-3.5 py-1 text-xs font-bold text-[#0F2752]">
            <ShieldCheck className="h-3.5 w-3.5" /> Pricing &amp; Plans
          </span>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F2752] sm:text-5xl">
            Transparent Water Tanker{' '}
            <span className="relative inline-block text-[#0F2752]">
              Pricing
              <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm text-slate-600 sm:text-base">
            Live prices, Half &amp; Full tanker options, delivery time, platform fee, peak hour
            charges &amp; GST fetched directly from Admin Panel for{' '}
            <strong className="text-[#0F2752]">{catalog?.city.name || 'your city'}</strong>.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-[#0F2752]">
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFE0B8] font-bold text-[#0F2752]">
                ₹
              </span>
              Live &amp; Transparent Pricing
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFE0B8] text-[#0F2752]">
                <Truck className="h-3.5 w-3.5" />
              </span>
              Half &amp; Full Tanker Options
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFE0B8] text-[#0F2752]">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              No Hidden Platform Fee
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFE0B8] text-[#0F2752]">
                <FileText className="h-3.5 w-3.5" />
              </span>
              GST Included &amp; Clear Billing
            </span>
          </div>

          {cities.length > 0 && (
            <div className="mt-7 flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5D2A4] bg-white px-4 py-2 shadow-sm">
                <MapPin className="h-4 w-4 text-[#0F2752]" />
                <select
                  value={cityId}
                  onChange={(e) => setCityId(e.target.value)}
                  className="bg-transparent text-sm font-bold text-[#0F2752] focus:outline-none"
                >
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.state})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Tanker Catalog Cards */}
      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        {isLoading ? (
          <div className="rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-10 text-center text-sm text-slate-500">
            Loading live tanker pricing from database...
          </div>
        ) : (
          <div
            ref={plansScrollRef}
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:gap-8 md:overflow-visible"
          >
            {tankers.map((t, idx) => {
              const activeVar =
                t.supportsHalfTanker && variantByCap[t.capacityLiters] === 'HALF' ? 'HALF' : 'FULL';
              const shownPrice =
                activeVar === 'HALF' && t.halfTotalMinor !== undefined
                  ? t.halfTotalMinor
                  : t.fullTotalMinor;
              const gradients = [
                'from-[#0F2752] to-[#0F2752]',
                'from-[#0F2752] to-[#0F2752]',
                'from-[#0F2752] to-[#0F2752]',
              ];
              const grad = gradients[idx % gradients.length];
              const dotColors = ['bg-[#0F2752]', 'bg-[#0F2752]', 'bg-[#0F2752]'];
              const dotColor = dotColors[idx % dotColors.length];

              return (
                <div
                  key={t.id}
                  className="flex min-w-[82vw] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] shadow-lg transition hover:-translate-y-1 hover:shadow-xl md:min-w-0"
                >
                  <div>
                    {/* Curved Gradient Top Header */}
                    <div
                      className={`relative bg-gradient-to-br ${grad} px-6 pb-10 pt-6 text-white rounded-b-[40%]`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-white px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0F2752] shadow-sm">
                          {t.badge || `${t.capacityLiters / 1000} KL`}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
                          <Clock className="h-3 w-3" /> {t.deliveryTimeLabel}
                        </span>
                      </div>

                      <p className="mt-5 text-center text-4xl font-extrabold tracking-tight text-white">
                        {formatCurrencyMinor(shownPrice)}
                      </p>
                      <p className="mt-1 text-center text-xs font-medium text-white/85">
                        {t.title} · {activeVar === 'HALF' ? 'Half Load' : 'Full Load'}
                      </p>
                    </div>

                    {/* Card Body / Overview */}
                    <div className="px-6 pb-4 pt-5">
                      {t.supportsHalfTanker && (
                        <div className="mb-4 flex justify-center">
                          <div className="inline-flex rounded-full border border-[#E5D2A4] bg-[#F6E9C8] p-1">
                            <button
                              type="button"
                              onClick={() =>
                                setVariantByCap((prev) => ({ ...prev, [t.capacityLiters]: 'FULL' }))
                              }
                              className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                                activeVar === 'FULL'
                                  ? 'bg-[#0F2752] text-white shadow-sm'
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
                              className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                                activeVar === 'HALF'
                                  ? 'bg-[#0F2752] text-white shadow-sm'
                                  : 'text-slate-600'
                              }`}
                            >
                              Half Tanker
                            </button>
                          </div>
                        </div>
                      )}

                      <p className="text-sm font-bold text-[#0F2752]">Overview:</p>
                      <p className="mt-0.5 text-xs text-slate-500">{t.subtitle}</p>

                      <ul className="mt-4 space-y-2.5 text-xs text-slate-600">
                        <li className="flex items-center gap-2.5">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                          Free base radius up to {t.freeDistanceKm} km (then{' '}
                          {formatCurrencyMinor(t.perKmChargeMinor)}/km)
                        </li>
                        <li className="flex items-center gap-2.5">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                          Platform fee: {formatCurrencyMinor(t.platformFeeMinor)} · Advance:{' '}
                          {t.instantAdvancePercent}%
                        </li>
                        <li className="flex items-center gap-2.5">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                          {t.isPeakHoursActive
                            ? `Peak charge active: +${formatCurrencyMinor(t.peakHourChargeMinor)}`
                            : `Peak window (${t.peakHoursLabel || 'Standard hours'}): ${t.peakMultiplier}x`}
                        </li>
                        <li className="flex items-center gap-2.5">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                          Incl. {t.taxPercent}% GST &amp; verified Gate PIN delivery
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="px-6 pb-6 pt-2">
                    <Link
                      to={`/book?capacity=${t.capacityLiters}&variant=${activeVar}&cityId=${cityId}`}
                      className={`block w-full rounded-full bg-gradient-to-r ${grad} py-3 text-center text-sm font-bold text-white shadow-md transition hover:opacity-95`}
                    >
                      Book {t.capacityLiters.toLocaleString('en-IN')} L ({activeVar === 'HALF' ? 'Half' : 'Full'})
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* All Prices at a Glance Table */}
        <div className="mt-10 overflow-hidden rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] shadow-sm">
          <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-[#E5D2A4] bg-[#F6E9C8] px-6 py-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#0F2752]">
                  All Live Tanker Rates{' '}
                  <span className="relative inline-block text-[#0F2752]">
                    at a Glance
                    <span className="absolute -bottom-0.5 left-0 h-0.5 w-full rounded-full bg-[#0F2752]" />
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Compare full &amp; half tanker prices, delivery ETA, platform fee and extra km
                  charges in one place.
                </p>
              </div>
            </div>
            <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-64 sm:block">
              <img
                src="/tttt.png"
                alt=""
                className="h-full w-full object-cover object-right"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#F6E9C8] via-[#F6E9C8]/60 to-transparent" />
            </div>
          </div>

          <div className="overflow-x-auto p-6">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="rounded-xl bg-[#F6E9C8] text-xs font-bold text-[#0F2752]">
                  <th className="rounded-l-xl px-4 py-3">Tanker Size</th>
                  <th className="px-4 py-3">Full Tanker (incl. GST)</th>
                  <th className="px-4 py-3">Half Tanker (incl. GST)</th>
                  <th className="px-4 py-3">Delivery ETA</th>
                  <th className="px-4 py-3">Platform Fee &amp; Extra Km</th>
                  <th className="rounded-r-xl px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tankers.map((t) => (
                  <tr key={t.id} className="transition hover:bg-[#F6E9C8]/60">
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-3 py-1 text-xs font-extrabold text-[#0F2752]">
                        {t.capacityLiters.toLocaleString('en-IN')} L
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-extrabold text-[#0F2752]">
                      {formatCurrencyMinor(t.fullTotalMinor)}
                    </td>
                    <td className="px-4 py-3.5">
                      {t.supportsHalfTanker && t.halfTotalMinor !== undefined ? (
                        <span className="inline-block rounded-full bg-[#EBF5FC] px-3 py-1 text-xs font-bold text-[#0F2752]">
                          {formatCurrencyMinor(t.halfTotalMinor)}
                        </span>
                      ) : (
                        <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                          Full Only
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#0F2752]" /> {t.deliveryTimeLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {formatCurrencyMinor(t.platformFeeMinor)} fee +{' '}
                      {formatCurrencyMinor(t.perKmChargeMinor)}/km (&gt;{t.freeDistanceKm} km)
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        to={`/book?capacity=${t.capacityLiters}&cityId=${cityId}`}
                        className="inline-block rounded-full bg-[#0F2752] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0F2752]"
                      >
                        Book Now →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Toggle Button for Live Price & Distance Calculator */}
        <div className="mt-6 md:hidden">
          <button
            type="button"
            onClick={() => setShowMobileCalc((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-2xl border border-[#E5D2A4] bg-[#0F2752] px-5 py-3.5 text-sm font-bold text-white shadow-sm"
          >
            <span className="inline-flex items-center gap-2">
              <Navigation className="h-4 w-4 text-[#E8C65B]" />
              Live Price &amp; Distance Calculator
            </span>
            <span>{showMobileCalc ? 'Hide ▲' : 'Calculate ▼'}</span>
          </button>
        </div>

        {/* Live Distance + Peak Hour Price Calculator */}
        <div className={`mt-4 md:mt-8 grid gap-6 lg:grid-cols-2 ${showMobileCalc ? 'block' : 'hidden md:grid'}`}>
          <div className="rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                <Navigation className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-xl font-extrabold text-[#0F2752]">
                  Live Price &amp;{' '}
                  <span className="relative inline-block text-[#0F2752]">
                    Distance Calculator
                    <span className="absolute -bottom-0.5 left-0 h-0.5 w-full rounded-full bg-[#0F2752]" />
                  </span>
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Calculate the exact live price for your water tanker based on tanker size, load
                  type, distance and {catalog?.city.name || 'city'} pricing rules.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Tanker Size</label>
                <select
                  value={calcCap}
                  onChange={(e) => {
                    const nextCap = Number(e.target.value);
                    setCalcCap(nextCap);
                    if (nextCap < 6000) setCalcVariant('FULL');
                  }}
                  className="w-full rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2 text-sm font-semibold text-[#0F2752]"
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
                  className="w-full rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2 text-sm font-semibold text-[#0F2752] disabled:bg-slate-100"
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
                  className="w-full rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2 text-sm font-semibold text-[#0F2752]"
                />
              </div>
            </div>

            {calcBreakdown && (
              <div className="mt-5 space-y-4">
                <div className="relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border border-[#E5D2A4] bg-gradient-to-r from-[#EFE0B8]/70 to-[#F6E9C8] px-5 py-4">
                  <div className="relative z-10">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0F2752]">
                      Estimated Price
                    </p>
                    <p className="mt-0.5 text-3xl font-extrabold text-[#0F2752]">
                      {formatCurrencyMinor(calcBreakdown.totalMinor)}
                    </p>
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-48 sm:block">
                    <img
                      src="/tttt.png"
                      alt=""
                      className="h-full w-full object-cover object-right"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#EBF7F7] via-[#EBF7F7]/55 to-transparent" />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5D2A4] bg-[#F6E9C8]/60 p-4 text-xs">
                  <p className="mb-2.5 font-bold text-[#0F2752]">Price Breakup (Estimated)</p>
                  <div className="space-y-2 text-slate-600">
                    <div className="flex justify-between">
                      <span>
                        Base Price ({calcCap.toLocaleString('en-IN')} L –{' '}
                        {effectiveCalcVariant === 'HALF' ? 'Half' : 'Full'})
                      </span>
                      <span className="font-bold text-[#0F2752]">
                        {formatCurrencyMinor(calcBreakdown.baseMinor)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery / Distance Charge ({calcDistanceKm} km)</span>
                      <span className="font-bold text-[#0F2752]">
                        {formatCurrencyMinor(calcBreakdown.deliveryDistMinor)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Peak Hour Charge</span>
                      <span className="font-bold text-[#0F2752]">
                        {formatCurrencyMinor(calcBreakdown.peakMinor)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Platform Fee</span>
                      <span className="font-bold text-[#0F2752]">
                        {formatCurrencyMinor(calcBreakdown.platformFeeMinor)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>GST ({catalog?.feesSummary.taxPercent ?? 18}%)</span>
                      <span className="font-bold text-[#0F2752]">
                        {formatCurrencyMinor(calcBreakdown.taxMinor)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[#E5D2A4] pt-2 text-sm font-extrabold text-[#0F2752]">
                      <span>Total Amount</span>
                      <span className="text-[#0F2752]">
                        {formatCurrencyMinor(calcBreakdown.totalMinor)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Sun className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-extrabold text-[#0F2752]">
                  Peak Hour &amp; <span className="text-[#0F2752]">Surge Rules</span>
                </h3>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Pricing may be higher during peak hours or high demand periods. Any peak multiplier
                or peak flat surcharge configured in the Admin Panel appears transparently in your
                quote before advance payment.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-[#0F2752]">
                <Clock className="h-4 w-4 text-amber-600" />
                Active Peak Hours:{' '}
                <strong className="text-[#0F2752]">{catalog?.feesSummary.peakHoursLabel}</strong>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                  <RefreshCw className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-extrabold text-[#0F2752]">
                  Advance &amp; <span className="text-[#0F2752]">Refund Policy</span>
                </h3>
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="space-y-3 text-xs text-slate-600">
                  <div>
                    <p className="font-bold text-[#0F2752]">Advance Payment</p>
                    <p>
                      Instant bookings require{' '}
                      <span className="rounded bg-[#EFE0B8] px-1.5 py-0.5 font-bold text-[#0F2752]">
                        {catalog?.feesSummary.instantAdvancePercent ?? 20}%
                      </span>{' '}
                      advance to confirm your order.
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-[#0F2752]">Scheduled Booking</p>
                    <p>
                      Scheduled bookings require{' '}
                      <span className="rounded bg-[#EFE0B8] px-1.5 py-0.5 font-bold text-[#0F2752]">
                        {catalog?.feesSummary.scheduledAdvancePercent ?? 50}%
                      </span>{' '}
                      advance at the time of booking.
                    </p>
                  </div>
                </div>
                <img
                  src="/trust-wallet.jpg"
                  alt=""
                  className="hidden h-24 w-24 shrink-0 rounded-2xl object-cover mix-blend-multiply sm:block"
                />
              </div>

              <p className="mt-4 rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3.5 py-2 text-xs font-semibold text-[#0F2752]">
                Free cancellation is available prior to tanker assignment.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function SocietiesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [cityId, setCityId] = useState<string>('');
  const [zoneId, setZoneId] = useState<string>('');
  const socPlansScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = socPlansScrollRef.current;
    if (!el) return;
    const timer = window.setInterval(() => {
      if (window.innerWidth >= 768) return;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 0) return;
      if (el.scrollLeft + 24 >= maxScroll) {
        el.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        el.scrollBy({ left: Math.round(el.clientWidth * 0.85), behavior: 'smooth' });
      }
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);
  const [deliveriesPerWeek, setDeliveriesPerWeek] = useState<number>(3);
  const [tankerSize, setTankerSize] = useState<number>(10000);
  const [tankersPerDelivery, setTankersPerDelivery] = useState<number>(2);
  const [isCustomTankers, setIsCustomTankers] = useState(false);
  const [customTankersCount, setCustomTankersCount] = useState('6');
  const [preferredTimeWindow, setPreferredTimeWindow] = useState<string>('');
  const [isCustomTimeWindow, setIsCustomTimeWindow] = useState(false);
  const [customTimeWindow, setCustomTimeWindow] = useState('');

  // Priority Society Request Form States
  const [societyName, setSocietyName] = useState('');
  const [registrationOrGstin, setRegistrationOrGstin] = useState('');
  const [totalFlatsOrUnits, setTotalFlatsOrUnits] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [localityName, setLocalityName] = useState('');
  const [pincode, setPincode] = useState('');
  const [gateInstructions, setGateInstructions] = useState('');
  const [authorisedPersonName, setAuthorisedPersonName] = useState(user?.name ?? '');
  const [authorisedDesignation] = useState('Secretary / Facility Manager');
  const [authorisedPersonMobile, setAuthorisedPersonMobile] = useState(
    (user?.mobile ?? '').replace(/^\+91/, '')
  );
  const [contactPersonName, setContactPersonName] = useState('');
  const [contactPersonMobile, setContactPersonMobile] = useState('');
  const [notes, setNotes] = useState('');
  const [submitMsg, setSubmitMsg] = useState('');
  const [submitError, setSubmitError] = useState('');

  const { data: citiesRes, isLoading: citiesLoading, isError: citiesError, refetch: refetchCities } = useQuery({
    queryKey: ['society-cities'],
    queryFn: () => api.cities.listPublic(),
    retry: 3,
    retryDelay: 2000,
    refetchOnWindowFocus: true,
  });
  const cities = (citiesRes?.data ?? []).map((c) => ({ ...c, id: c.id || (c as { _id?: string })._id || '' }));

  useEffect(() => {
    if (cities.length > 0 && (!cityId || !cities.some((c) => c.id === cityId))) {
      setCityId(cities[0].id);
    }
  }, [cities, cityId]);

  const { data: zonesRes, isLoading: zonesLoading } = useQuery({
    queryKey: ['society-zones', cityId],
    queryFn: () => api.cities.listZones(cityId),
    enabled: Boolean(cityId),
    retry: 3,
    retryDelay: 2000,
    refetchOnWindowFocus: true,
  });
  const zones = (zonesRes?.data ?? []).map((z) => ({ ...z, id: z.id || (z as { _id?: string })._id || '' }));

  useEffect(() => {
    setZoneId('');
  }, [cityId]);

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

  const effectiveTankersPerDelivery = isCustomTankers
    ? Math.max(1, Number(customTankersCount) || 1)
    : tankersPerDelivery;
  const effectiveTimeWindow = isCustomTimeWindow
    ? customTimeWindow.trim() || 'Custom Time Slot'
    : preferredTimeWindow;

  const liveRateEntry = program?.liveRatesByCapacity?.[String(tankerSize)];
  const unitPriceMinor = liveRateEntry?.discountedUnitMinor ?? 0;
  const standardUnitMinor = liveRateEntry?.standardUnitMinor ?? 0;
  const monthlyTrips = deliveriesPerWeek * 4 * effectiveTankersPerDelivery;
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
      const selectedZone = zones.find((z) => z.id === zoneId);
      const combinedLocality = [selectedZone?.name, localityName.trim()].filter(Boolean).join(' - ');
      return api.societies.createRequest({
        cityId,
        societyName: societyName.trim(),
        registrationOrGstin: registrationOrGstin.trim() || undefined,
        totalFlatsOrUnits: totalFlatsOrUnits ? Number(totalFlatsOrUnits) : undefined,
        fullAddress: fullAddress.trim(),
        localityName: combinedLocality || undefined,
        pincode: pincode.trim() || undefined,
        gateInstructions: gateInstructions.trim() || undefined,
        authorisedPersonName: authorisedPersonName.trim(),
        authorisedDesignation: authorisedDesignation.trim() || undefined,
        authorisedPersonMobile: fmtPhone(authorisedPersonMobile),
        contactPersonName: contactPersonName.trim(),
        contactPersonMobile: fmtPhone(contactPersonMobile),
        deliveriesPerWeek,
        capacityLiters: tankerSize,
        tankersPerDelivery: effectiveTankersPerDelivery,
        preferredTimeWindow: effectiveTimeWindow || 'Morning (9:00 AM - 12:00 PM)',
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
    <div className="relative min-h-screen bg-[#F6E9C8] pb-16">
      {/* Full-page Muted Looping Background Video (Hero to Footer) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <video
          src="/gemini_generated_video_560d70eb.mp4"
          autoPlay
          muted
          loop
          playsInline
          className="h-full w-full scale-105 object-cover blur-[1.5px]"
        />
        <div className="absolute inset-0 bg-[#F6E9C8]/65" />
      </div>

      <section className="relative pb-0 pt-10 sm:pt-14">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F2752]/20 bg-[#EFE0B8] px-3.5 py-1.5 text-xs font-bold text-[#0F2752]">
              <Building2 className="h-3.5 w-3.5" />
              {program?.heroBadge || 'Apartments, Gated Communities & Associations'}
            </span>

            <h1 className="mt-4 text-3xl font-extrabold leading-[1.12] tracking-tight text-[#0F2752] sm:text-5xl">
              {program?.heroTitle || (
                <>
                  Built for Facility Managers
                  <br />
                  &amp;{' '}
                  <span className="relative inline-block text-[#0F2752]">
                    Housing Societies
                    <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
                  </span>
                </>
              )}
            </h1>

            <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-600 sm:text-base">
              {program?.heroSubtitle ||
                'Reliable and hassle-free bulk water supply with verified tankers, priority scheduled slots, gate OTP security, and consolidated monthly GST billing.'}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  document.getElementById('society-estimator')?.scrollIntoView({ behavior: 'smooth' })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F2752] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#0F2752]"
              >
                Request Bulk Supply →
              </button>
              <a
                href="tel:+916264601696"
                className="inline-flex items-center gap-2 rounded-xl border border-[#0F2752]/30 bg-white px-5 py-3 text-sm font-semibold text-[#0F2752] shadow-sm transition hover:bg-slate-50"
              >
                <PhoneCall className="h-4 w-4 text-[#0F2752]" /> Talk to Our Team
              </a>
            </div>
          </div>

          {/* Mobile Society Hero Image */}
          {/* <div className="mt-7 overflow-hidden rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] shadow-sm lg:hidden">
            <img
              src="/society-hero.jpg"
              alt="Housing Society Water Tanker Delivery"
              className="h-48 w-full object-cover object-center"
            />
          </div> */}
        </div>
      </section>

      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Admin Approval Policy Notice */}
        {program && (
          <div className="overflow-hidden rounded-3xl border border-[#E5D2A4] bg-[#F6E9C8] p-6 shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <h2 className="text-xl font-extrabold text-[#0F2752] sm:text-2xl">
                    {program.approvalPolicyTitle}
                  </h2>
                </div>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600">
                  {program.approvalPolicyDescription}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] font-bold text-[#0F2752] lg:flex lg:flex-nowrap lg:items-center lg:gap-1.5">
                  {[
                    { icon: FileText, label: 'Society Plan Request' },
                    { icon: ShieldCheck, label: 'Admin Verification' },
                    { icon: Clock, label: 'Priority Slot Allocation' },
                    { icon: Truck, label: 'Assign Verified Fleet Partner' },
                    { icon: Landmark, label: 'Consolidated GST Invoice' },
                  ].map((step, i, arr) => {
                    const StepIcon = step.icon;
                    return (
                      <div
                        key={step.label}
                        className={`flex items-center gap-1.5 ${
                          i === arr.length - 1 ? 'col-span-2 mx-auto w-fit lg:col-span-1 lg:mx-0' : ''
                        }`}
                      >
                        <div className="flex w-full items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E5D2A4] bg-white px-2.5 py-1.5 shadow-sm lg:w-auto">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#EFE0B8] text-[#0F2752]">
                            <StepIcon className="h-3 w-3" />
                          </span>
                          <span className="truncate">{step.label}</span>
                        </div>
                        {i < arr.length - 1 && (
                          <span className="hidden font-bold text-slate-400 lg:inline">›</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <img
                src="/society-feat-3.jpg"
                alt="Admin Verified Workflow"
                className="hidden h-36 w-36 shrink-0 rounded-2xl object-contain mix-blend-multiply lg:block"
              />
            </div>
          </div>
        )}

        {/* Dynamic Society Features — Single-Line Infinite Marquee Loop */}
        {/* <div className="overflow-hidden py-2">
          <style>{`
            @keyframes society-marquee {
              0% { transform: translateX(0%); }
              100% { transform: translateX(-50%); }
            }
            .animate-society-marquee {
              display: flex;
              width: max-content;
              animation: society-marquee 32s linear infinite;
            }
            .animate-society-marquee:hover {
              animation-play-state: paused;
            }
          `}</style>
          <div className="animate-society-marquee gap-5">
            {[...(program?.features ?? []), ...(program?.features ?? [])].map((f, idx) => {
              const featImages = [
                '/society-feat-1.jpg',
                '/society-feat-2.jpg',
                '/society-feat-3.jpg',
                '/society-feat-4.jpg',
                '/society-feat-5.jpg',
                '/society-feat-6.jpg',
              ];
              const total = (program?.features ?? []).length || 6;
              const imgSrc = featImages[(idx % total) % featImages.length];
              return (
                <div
                  key={`${f.title}-${idx}`}
                  className="flex w-[280px] shrink-0 items-center justify-between gap-3 overflow-hidden rounded-3xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/55 p-4 shadow-sm backdrop-blur-md transition hover:border-[#0F2752]/30 hover:shadow-md sm:w-[340px] sm:p-5"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-extrabold text-[#0F2752]">{f.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{f.desc}</p>
                  </div>

                  <img
                    src={imgSrc}
                    alt={f.title}
                    className="h-28 w-28 shrink-0 rounded-2xl object-contain mix-blend-multiply"
                  />
                </div>
              );
            })}
          </div>
        </div> */}

        {/* Pre-Configured Society Bulk Packages from Admin Panel */}
        {(program?.packages?.length ?? 0) > 0 && (
          <div>
            <h2 className="text-2xl font-extrabold text-[#0F2752]">
              Society Contract Plans ({program?.societyDiscountPercent ?? 10}% Priority Savings)
            </h2>
            <div
              ref={socPlansScrollRef}
              className="mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:gap-8 md:overflow-visible"
            >
              {program!.packages.map((pkg, idx) => {
                const gradients = [
                  'from-[#0F2752] to-[#0F2752]',
                  'from-[#0F2752] to-[#0F2752]',
                  'from-[#0F2752] to-[#0F2752]',
                ];
                const grad = gradients[idx % gradients.length];
                const dotColors = ['bg-[#0F2752]', 'bg-[#0F2752]', 'bg-[#0F2752]'];
                const dotColor = dotColors[idx % dotColors.length];

                return (
                  <div
                    key={pkg.id}
                    className="flex min-w-[82vw] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-3xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 shadow-lg backdrop-blur-md transition hover:-translate-y-1 hover:shadow-xl md:min-w-0"
                  >
                    <div>
                      <div
                        className={`relative bg-gradient-to-br ${grad} px-6 pb-9 pt-6 text-white rounded-b-[40%]`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-white px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0F2752] shadow-sm">
                            {pkg.badge || 'PLAN'}
                          </span>
                          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white">
                            {pkg.discountPercent}% OFF
                          </span>
                        </div>

                        <p className="mt-5 text-center text-3xl font-extrabold tracking-tight text-white">
                          {pkg.estimatedMonthlyMinor
                            ? formatCurrencyMinor(pkg.estimatedMonthlyMinor)
                            : '--'}
                          <span className="text-xs font-medium text-white/80"> /mo est.</span>
                        </p>
                        <p className="mt-1 text-center text-xs font-semibold text-white/90">
                          {pkg.name}
                        </p>
                      </div>

                      <div className="px-6 pb-4 pt-5">
                        <p className="text-sm font-bold text-[#0F2752]">{pkg.recommendedFor}</p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {pkg.description}
                        </p>

                        <ul className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                          {pkg.highlights.map((h) => (
                            <li key={h} className="flex items-center gap-2.5">
                              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
                              {h}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="px-6 pb-6 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTankerSize(pkg.capacityLiters);
                          setDeliveriesPerWeek(pkg.deliveriesPerWeek);
                          setTankersPerDelivery(pkg.tankersPerDelivery);
                          document
                            .getElementById('society-estimator')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className={`block w-full rounded-full bg-gradient-to-r ${grad} py-3 text-center text-xs font-bold text-white shadow-md transition hover:opacity-95`}
                      >
                        Use This Plan in Estimator →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Who We Serve */}
        <WhoWeServeSection />

        {/* Live Monthly Estimator + Request Form */}
        <div
          id="society-estimator"
          className="relative overflow-hidden rounded-3xl border border-[#E5D2A4] bg-[#F6E9C8] p-6 shadow-sm sm:p-10"
        >
          <div className="grid items-start gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-3.5 py-1 text-xs font-bold text-[#0F2752]">
                <Building2 className="h-3.5 w-3.5" /> Housing Societies &amp; Apartments
              </span>

              <h2 className="text-2xl font-extrabold leading-tight text-[#0F2752] sm:text-3xl">
                Estimate &amp; Apply for Priority{' '}
                <span className="relative inline-block text-[#0F2752]">
                  Society Supply
                  <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
                </span>
              </h2>
              <p className="text-sm text-slate-600">
                Rates pull live from your selected city&apos;s Admin pricing rules with{' '}
                <strong className="text-[#0F2752]">
                  {program?.societyDiscountPercent ?? 10}% society contract discount
                </strong>
                .
              </p>

              <ol className="space-y-3.5 text-sm text-slate-700">
                {(program?.workflowSteps ?? []).map((step) => (
                  <li key={step.stepNumber} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F2752] text-xs font-bold text-white shadow-sm">
                      {step.stepNumber}
                    </span>
                    <div className="rounded-xl border border-[#E5D2A4] bg-white/90 px-3.5 py-2.5 shadow-sm flex-1">
                      <div className="font-bold text-[#0F2752]">{step.title}</div>
                      <div className="mt-0.5 text-xs text-slate-600">{step.description}</div>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 p-5 shadow-sm backdrop-blur-md">
                <div>
                  <div className="text-xs font-semibold text-slate-500">
                    Live Monthly Estimate ({monthlyTrips} tankers/month)
                  </div>
                  <div className="mt-1 text-3xl font-extrabold text-[#0F2752]">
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
                <div className="shrink-0 rounded-xl bg-[#EFE0B8] px-3 py-2 text-center">
                  <p className="text-base font-extrabold text-[#0F2752]">
                    {program?.societyDiscountPercent ?? 10}%
                  </p>
                  <p className="text-[10px] font-bold text-[#0F2752]">Society Discount</p>
                </div>
              </div>

              <div className="flex gap-2.5">
                <Link
                  to={`/book?type=INSTANT&capacity=${tankerSize}${cityId ? `&cityId=${cityId}` : ''}`}
                  className="flex-1 rounded-xl bg-[#0F2752] py-2.5 text-center text-xs font-bold text-white shadow-sm transition hover:bg-[#0F2752]"
                >
                  Book Single Instant
                </Link>
                <Link
                  to={`/book?type=SCHEDULED&capacity=${tankerSize}${cityId ? `&cityId=${cityId}` : ''}`}
                  className="flex-1 rounded-xl border border-[#0F2752]/30 bg-white py-2.5 text-center text-xs font-bold text-[#0F2752] shadow-sm transition hover:bg-[#F6E9C8]"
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
              className="rounded-3xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/60 p-6 shadow-sm backdrop-blur-md lg:col-span-7 space-y-4"
            >
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#0F2752]">
                    Estimate &amp; Submit Society Plan
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enter your requirements to get a live estimate and priority supply.
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between">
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
                    onChange={(e) => setCityId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white/90 px-3 py-2 text-sm"
                  >
                    {cities.length === 0 && (
                      <option value="">
                        {citiesLoading ? 'Loading cities...' : 'No active cities found'}
                      </option>
                    )}
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Zone</label>
                  <select
                    value={zoneId}
                    onChange={(e) => setZoneId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white/90 px-3 py-2 text-sm"
                  >
                    <option value="">
                      {zonesLoading ? 'Loading zones...' : 'All Zones / Select Zone'}
                    </option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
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
                          ? 'border-[#0F2752] bg-[#0F2752] text-white'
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
                    value={isCustomTankers ? 'custom' : String(tankersPerDelivery)}
                    onChange={(e) => {
                      if (e.target.value === 'custom') {
                        setIsCustomTankers(true);
                      } else {
                        setIsCustomTankers(false);
                        setTankersPerDelivery(Number(e.target.value));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {(program?.tankersPerDeliveryOptions ?? [1, 2, 3, 4, 5]).map((n) => (
                      <option key={n} value={n}>
                        {n} Tanker{n > 1 ? 's' : ''}
                      </option>
                    ))}
                    <option value="custom">Custom Tanker Count</option>
                  </select>
                  {isCustomTankers && (
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={customTankersCount}
                      onChange={(e) => setCustomTankersCount(e.target.value)}
                      placeholder="Enter number of tankers"
                      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Preferred Time Window
                  </label>
                  <select
                    value={isCustomTimeWindow ? 'custom' : preferredTimeWindow}
                    onChange={(e) => {
                      if (e.target.value === 'custom') {
                        setIsCustomTimeWindow(true);
                      } else {
                        setIsCustomTimeWindow(false);
                        setPreferredTimeWindow(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {(program?.timeWindows ?? []).map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                    <option value="custom">Custom Time Slot</option>
                  </select>
                  {isCustomTimeWindow && (
                    <input
                      type="text"
                      value={customTimeWindow}
                      onChange={(e) => setCustomTimeWindow(e.target.value)}
                      placeholder="e.g. 7:30 AM - 8:30 AM"
                      className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  )}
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
                className="w-full rounded-xl bg-[#0F2752] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#008681]"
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
          <div className="rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm space-y-3">
            <h3 className="text-lg font-bold text-[#0F2752]">Your Submitted Society Requests</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {myPlans.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-200 p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#0F2752]">#{p.requestCode}</span>
                    <span className="rounded-full bg-[#EFE0B8] px-2.5 py-0.5 font-bold text-[#0F2752]">
                      {p.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-[#0F2752]">{p.societyName}</div>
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

  const [showSupplierModal, setShowSupplierModal] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('register') === '1';
    } catch {
      return false;
    }
  });

  const [supName, setSupName] = useState('');
  const [supMobile, setSupMobile] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supCityId, setSupCityId] = useState('');
  const [supRole, setSupRole] = useState<'INDIVIDUAL_OWNER' | 'MULTIPLE_TANKER_OWNER'>('INDIVIDUAL_OWNER');
  const [supTankerCount, setSupTankerCount] = useState('2');
  const [supTankerSizes, setSupTankerSizes] = useState<number[]>([6000]);
  const [supSubmitting, setSupSubmitting] = useState(false);
  const [supSuccess, setSupSuccess] = useState('');
  const [supError, setSupError] = useState('');

  const { data: supCitiesRes } = useQuery({
    queryKey: ['supplier-reg-cities'],
    queryFn: () => api.cities.listPublic(),
  });

  const supCities = supCitiesRes?.data ?? [];

  useEffect(() => {
    if (!supCityId && supCities.length > 0) {
      setSupCityId(supCities[0].id);
    }
  }, [supCities, supCityId]);

  const toggleTankerSize = (size: number) => {
    setSupTankerSizes((prev) =>
      prev.includes(size)
        ? prev.filter((s) => s !== size)
        : [...prev, size]
    );
  };

  const handleSupplierRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupError('');
    setSupSuccess('');

    const digits = supMobile.replace(/\D/g, '');

    if (digits.length < 10) {
      setSupError('Please enter a valid 10-digit mobile number.');
      return;
    }

    const mobile = digits.length === 10 ? `+91${digits}` : `+${digits}`;

    setSupSubmitting(true);

    try {
      await api.auth.supplierRegister({
        name: supName.trim(),
        mobile,
        address: supAddress.trim(),
        cityId: supCityId || undefined,
        role: supRole,
        tankerCount: supRole === 'MULTIPLE_TANKER_OWNER'
          ? Number(supTankerCount) || 1
          : 1,
        tankerSizes: supTankerSizes.length > 0 ? supTankerSizes : [6000],
      } as never);

      setSupSuccess(
        'Registration submitted! Our team & Admin Panel have received your details and will verify you shortly.'
      );

      setSupName('');
      setSupMobile('');
      setSupAddress('');
    } catch (err: any) {
      setSupError(err?.message || 'Failed to submit supplier registration.');
    } finally {
      setSupSubmitting(false);
    }
  };

  const closeSupplierModal = () => {
    setShowSupplierModal(false);
    setSupError('');
    setSupSuccess('');
  };

  return (
    <div className="min-h-screen overflow-hidden bg-[#FFFDF7] pb-16">

      {/* ================= HERO SECTION ================= */}

      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#081A32] via-[#0F2752] to-[#173B68] py-14 text-white sm:py-20 lg:py-24">

        <img
          src="/tttt.png"
          alt=""
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[60%] object-cover object-center opacity-30 lg:block"
        />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081A32] via-[#0F2752]/95 to-[#0F2752]/30" />

        <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[#E8C65B]/10 blur-3xl" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">

          {/* Hero Content */}

          <div className="lg:col-span-7">

            <span className="inline-flex items-center gap-2 rounded-full border border-[#E8C65B]/40 bg-white/10 px-4 py-2 text-xs font-bold text-[#F6E9C8] shadow-lg backdrop-blur">
              <Truck className="h-4 w-4 text-[#E8C65B]" />
              TANKERSEVA PARTNER NETWORK
            </span>

            <h1 className="mt-6 max-w-2xl text-4xl font-extrabold leading-[1.15] tracking-tight sm:text-5xl lg:text-6xl">
              More Trips for Your Tankers.

              <span className="mt-2 block text-[#E8C65B]">
                Less Running Around.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-7 text-slate-200 sm:text-lg">
              Get more water delivery orders near your base, manage your
              tankers and drivers, and receive your payments every night
              with the TankerSeva Partner App.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">

              <button
                type="button"
                onClick={() => setShowSupplierModal(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E8C65B] px-7 py-3.5 text-sm font-extrabold text-[#0F2752] shadow-xl shadow-black/20 transition duration-300 hover:-translate-y-1 hover:bg-[#F6E9C8]"
              >
                Register as Supplier
                <ArrowRight className="h-4 w-4" />
              </button>

              <a
                href="tel:+916264601696"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-7 py-3.5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20"
              >
                <PhoneCall className="h-4 w-4 text-[#E8C65B]" />
                Call Partner Team
              </a>

            </div>

            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-slate-300 sm:text-sm">

              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#E8C65B]" />
                Verified Partners
              </span>

              <span className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#E8C65B]" />
                Daily Settlements
              </span>

            </div>
          </div>

          {/* Supplier Dashboard Preview */}

          <div className="relative mx-auto w-full max-w-sm lg:col-span-5">

            <div className="absolute -inset-4 rounded-[2rem] bg-[#E8C65B]/10 blur-2xl" />

            <div className="relative rounded-[2rem] border border-white/15 bg-[#102746]/90 p-5 shadow-2xl backdrop-blur-xl sm:p-6">

              <div className="flex items-center justify-between">

                <div>
                  <p className="text-xs font-medium tracking-wider text-slate-400">
                    SUPPLIER DASHBOARD
                  </p>

                  <h3 className="mt-1 text-lg font-extrabold text-white">
                    Your Business
                  </h3>
                </div>

                <div className="rounded-xl bg-emerald-400/10 p-3">
                  <Truck className="h-6 w-6 text-emerald-400" />
                </div>

              </div>

              <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-3">

                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />

                <span className="text-sm font-semibold text-emerald-300">
                  Accepting orders
                </span>

              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">

                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-slate-400">Trips today</p>
                  <p className="mt-2 text-2xl font-extrabold text-white">4</p>
                  <p className="mt-1 text-[11px] text-emerald-400">
                    Active trips
                  </p>
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs text-slate-400">Settlement</p>
                  <p className="mt-2 text-xl font-extrabold text-[#E8C65B]">
                    9 PM
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Daily payout
                  </p>
                </div>

              </div>

              <div className="mt-4 rounded-2xl border border-[#E8C65B]/30 bg-[#E8C65B]/10 p-4">

                <div className="flex items-center justify-between">

                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#E8C65B]">
                    New request
                  </span>

                  <span className="rounded-full bg-[#E8C65B] px-2.5 py-1 text-[10px] font-bold text-[#0F2752]">
                    NEW
                  </span>

                </div>

                <p className="mt-3 text-sm font-bold text-white">
                  Water Tanker · Your Zone
                </p>

                <p className="mt-1 text-xs text-slate-300">
                  10 KL Full · Advance confirmed
                </p>

              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-white/5 p-3">

                <div className="flex items-center gap-3">

                  <div className="rounded-lg bg-[#E8C65B]/15 p-2">
                    <Truck className="h-5 w-5 text-[#E8C65B]" />
                  </div>

                  <div>
                    <p className="text-xs font-bold text-white">
                      Your tanker
                    </p>

                    <p className="mt-1 text-[11px] text-slate-400">
                      Driver on active trip
                    </p>
                  </div>

                </div>

                <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-[10px] font-bold text-emerald-300">
                  On the way
                </span>

              </div>

            </div>
          </div>

        </div>
      </section>

      {/* ================= BENEFITS SECTION ================= */}

      <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-6 lg:mt-20 lg:px-8">

        <div className="mx-auto max-w-2xl text-center">

          <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#B18A25]">
            BUILT FOR TANKER OWNERS
          </span>

          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F2752] sm:text-4xl">
            Grow Your Tanker Business
          </h2>

          <p className="mt-4 text-sm leading-6 text-slate-600 sm:text-base">
            Spend less time searching for customers and more time
            completing profitable deliveries.
          </p>

        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">

          {benefits.map((b, index) => {
            const Icon = b.icon;

            return (
              <div
                key={b.title}
                className="group rounded-3xl border border-[#E5D2A4]/70 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-2 hover:border-[#D8B64F] hover:shadow-xl"
              >

                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F6E9C8] transition group-hover:bg-[#E8C65B]">
                  <Icon className="h-7 w-7 text-[#0F2752]" />
                </div>

                <span className="mt-6 block text-xs font-bold tracking-wider text-[#B18A25]">
                  BENEFIT 0{index + 1}
                </span>

                <h3 className="mt-2 text-lg font-extrabold text-[#0F2752]">
                  {b.title}
                </h3>

                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {b.desc}
                </p>

              </div>
            );
          })}

        </div>
      </section>

      {/* ================= REGISTRATION MODAL ================= */}

      {showSupplierModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#081A32]/75 p-3 backdrop-blur-sm sm:p-5"
          onClick={closeSupplierModal}
        >

          <div
            className="relative max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E5D2A4] bg-[#FFFDF7] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >

            {/* Modal Header */}

            <div className="sticky top-0 z-10 flex items-start justify-between border-b border-[#E5D2A4]/70 bg-[#FFFDF7] px-5 py-5 sm:px-8">

              <div>

                <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#B18A25]">
                  TANKERSEVA PARTNER
                </span>

                <h3 className="mt-1 text-xl font-extrabold text-[#0F2752] sm:text-2xl">
                  Register as a Supplier
                </h3>

                <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
                  Enter your details to join our supplier network.
                </p>

              </div>

              <button
                type="button"
                onClick={closeSupplierModal}
                aria-label="Close registration form"
                className="ml-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5D2A4] bg-white text-lg text-[#0F2752] transition hover:bg-[#F6E9C8]"
              >
                ✕
              </button>

            </div>

            {/* Form */}

            <form
              onSubmit={handleSupplierRegister}
              className="space-y-5 px-5 py-6 sm:px-8"
            >

              {/* Personal Details */}

              <div>
                <h4 className="text-sm font-extrabold text-[#0F2752]">
                  Personal Information
                </h4>

                <p className="mt-1 text-xs text-slate-500">
                  Tell us how we can contact you.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">

                <div className="sm:col-span-2">

                  <label className="mb-2 block text-xs font-bold text-[#0F2752]">
                    Full Name *
                  </label>

                  <input
                    required
                    value={supName}
                    onChange={(e) => setSupName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-[#D9CCAA] bg-white px-4 py-3 text-sm text-[#0F2752] outline-none transition placeholder:text-slate-400 focus:border-[#0F2752] focus:ring-2 focus:ring-[#0F2752]/10"
                  />

                </div>

                <div>

                  <label className="mb-2 block text-xs font-bold text-[#0F2752]">
                    Mobile Number *
                  </label>

                  <input
                    required
                    type="tel"
                    value={supMobile}
                    onChange={(e) => setSupMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full rounded-xl border border-[#D9CCAA] bg-white px-4 py-3 text-sm text-[#0F2752] outline-none transition placeholder:text-slate-400 focus:border-[#0F2752] focus:ring-2 focus:ring-[#0F2752]/10"
                  />

                </div>

                <div>

                  <label className="mb-2 block text-xs font-bold text-[#0F2752]">
                    City *
                  </label>

                  <select
                    required
                    value={supCityId}
                    onChange={(e) => setSupCityId(e.target.value)}
                    className="w-full rounded-xl border border-[#D9CCAA] bg-white px-4 py-3 text-sm text-[#0F2752] outline-none focus:border-[#0F2752] focus:ring-2 focus:ring-[#0F2752]/10"
                  >
                    {supCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                </div>

                <div className="sm:col-span-2">

                  <label className="mb-2 block text-xs font-bold text-[#0F2752]">
                    Complete Address *
                  </label>

                  <input
                    required
                    value={supAddress}
                    onChange={(e) => setSupAddress(e.target.value)}
                    placeholder="Base / Garage / Office address"
                    className="w-full rounded-xl border border-[#D9CCAA] bg-white px-4 py-3 text-sm text-[#0F2752] outline-none transition placeholder:text-slate-400 focus:border-[#0F2752] focus:ring-2 focus:ring-[#0F2752]/10"
                  />

                </div>

              </div>

              <div className="border-t border-[#E5D2A4]/70 pt-5">

                <h4 className="text-sm font-extrabold text-[#0F2752]">
                  Business Information
                </h4>

                <p className="mt-1 text-xs text-slate-500">
                  Select your supplier category and tanker capacity.
                </p>

              </div>

              {/* Supplier Type */}

              <div>

                <label className="mb-3 block text-xs font-bold text-[#0F2752]">
                  Supplier Type *
                </label>

                <div className="grid gap-3 sm:grid-cols-2">

                  <button
                    type="button"
                    onClick={() => setSupRole('INDIVIDUAL_OWNER')}
                    className={`rounded-2xl border p-4 text-left transition ${
                      supRole === 'INDIVIDUAL_OWNER'
                        ? 'border-[#0F2752] bg-[#F6E9C8] shadow-sm ring-1 ring-[#0F2752]/10'
                        : 'border-[#E5D2A4] bg-white hover:bg-[#FFF9E9]'
                    }`}
                  >

                    <div className="flex items-center justify-between">

                      <Truck className="h-6 w-6 text-[#0F2752]" />

                      <span
                        className={`h-4 w-4 rounded-full border-2 ${
                          supRole === 'INDIVIDUAL_OWNER'
                            ? 'border-[#0F2752] bg-[#0F2752] ring-2 ring-[#0F2752]/20'
                            : 'border-slate-300'
                        }`}
                      />

                    </div>

                    <p className="mt-3 text-sm font-extrabold text-[#0F2752]">
                      Individual Owner
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      I own a tanker.
                    </p>

                  </button>

                  <button
                    type="button"
                    onClick={() => setSupRole('MULTIPLE_TANKER_OWNER')}
                    className={`rounded-2xl border p-4 text-left transition ${
                      supRole === 'MULTIPLE_TANKER_OWNER'
                        ? 'border-[#0F2752] bg-[#F6E9C8] shadow-sm ring-1 ring-[#0F2752]/10'
                        : 'border-[#E5D2A4] bg-white hover:bg-[#FFF9E9]'
                    }`}
                  >

                    <div className="flex items-center justify-between">

                      <Truck className="h-6 w-6 text-[#0F2752]" />

                      <span
                        className={`h-4 w-4 rounded-full border-2 ${
                          supRole === 'MULTIPLE_TANKER_OWNER'
                            ? 'border-[#0F2752] bg-[#0F2752] ring-2 ring-[#0F2752]/20'
                            : 'border-slate-300'
                        }`}
                      />

                    </div>

                    <p className="mt-3 text-sm font-extrabold text-[#0F2752]">
                      Fleet Owner
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      I own multiple tankers.
                    </p>

                  </button>

                </div>

              </div>

              {/* Number of Tankers */}

              {supRole === 'MULTIPLE_TANKER_OWNER' && (
                <div>

                  <label className="mb-2 block text-xs font-bold text-[#0F2752]">
                    Number of Tankers Available
                  </label>

                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={supTankerCount}
                    onChange={(e) => setSupTankerCount(e.target.value)}
                    className="w-full rounded-xl border border-[#D9CCAA] bg-white px-4 py-3 text-sm text-[#0F2752] outline-none focus:border-[#0F2752] focus:ring-2 focus:ring-[#0F2752]/10"
                  />

                </div>
              )}

              {/* Tanker Sizes */}

              <div>

                <label className="mb-3 block text-xs font-bold text-[#0F2752]">
                  Tanker Sizes Available
                </label>

                <div className="grid grid-cols-3 gap-2 sm:gap-3">

                  {[3000, 6000, 10000].map((size) => {

                    const selected = supTankerSizes.includes(size);

                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => toggleTankerSize(size)}
                        className={`rounded-xl border px-2 py-3 text-center text-xs font-extrabold transition sm:px-4 sm:text-sm ${
                          selected
                            ? 'border-[#0F2752] bg-[#F6E9C8] text-[#0F2752] shadow-sm'
                            : 'border-[#E5D2A4] bg-white text-slate-600 hover:bg-[#FFF9E9]'
                        }`}
                      >
                        <span className="block">
                          {selected ? '✓ ' : ''}
                          {size.toLocaleString('en-IN')} L
                        </span>
                      </button>
                    );
                  })}

                </div>

              </div>

              {/* Error Message */}

              {supError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium leading-5 text-red-700">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  {supError}
                </div>
              )}

              {/* Success Message */}

              {supSuccess && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium leading-5 text-emerald-700">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  {supSuccess}
                </div>
              )}

              {/* Submit Button */}

              <button
                type="submit"
                disabled={supSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0F2752] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg transition duration-300 hover:-translate-y-0.5 hover:bg-[#173B68] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {supSubmitting ? (
                  'Submitting Registration...'
                ) : (
                  <>
                    Submit Supplier Registration
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="text-center text-[11px] leading-5 text-slate-500">
                By submitting, you agree to be contacted by the TankerSeva
                partner verification team.
              </p>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}

