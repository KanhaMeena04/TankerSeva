import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CalendarClock,
  Check,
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
import { Link } from 'react-router-dom';
import { BOOKING_TYPES } from '@tankerseva/shared-constants';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { api } from '../services/api';

const CAPACITIES = [5000, 10000, 20000] as const;

const CAPACITY_META: Record<
  number,
  { title: string; subtitle: string; badge?: string; bestFor: string }
> = {
  5000: {
    title: '5 KL tanker · ≈ 5,000 litres',
    subtitle: 'Small homes and independent houses',
    bestFor: 'Small homes and independent houses',
  },
  10000: {
    title: '10 KL tanker · ≈ 10,000 litres',
    subtitle: 'Most homes, villas and small buildings',
    badge: 'Most booked',
    bestFor: 'Most homes, villas and small buildings',
  },
  20000: {
    title: '20 KL tanker · ≈ 20,000 litres',
    subtitle: 'Apartments, societies and construction sites',
    bestFor: 'Apartments, societies and construction sites',
  },
};

export function PricingShowcasePage() {
  const [waterCategory, setWaterCategory] = useState<'DRINKING' | 'NON_DRINKING'>('DRINKING');
  const [cityId, setCityId] = useState<string>('');
  const [calcSize, setCalcSize] = useState<number>(10000);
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

  const activeCity = cities.find((c) => c.id === cityId);

  const { data: matrixQuotes } = useQuery({
    queryKey: ['pricing-matrix', cityId],
    enabled: Boolean(cityId && activeCity),
    queryFn: async () => {
      if (!activeCity) return {};
      const coords = activeCity.center.coordinates;
      const results: Record<string, number> = {};
      await Promise.all(
        (['DRINKING', 'NON_DRINKING'] as const).flatMap((cat) =>
          CAPACITIES.map(async (cap) => {
            try {
              const res = await api.pricing.calculateQuote({
                cityId: activeCity.id,
                bookingType: BOOKING_TYPES.INSTANT,
                waterCategory: cat,
                items: [{ waterCategory: cat, capacityLiters: cap }],
                deliveryLocation: { type: 'Point', coordinates: coords },
              });
              results[`${cat}_${cap}`] = res.data.totalMinor;
            } catch {
              // Fallback to standard estimate if a city hasn't configured this capacity rule yet
            }
          })
        )
      );
      return results;
    },
  });

  const fallbackMinor = (cat: 'DRINKING' | 'NON_DRINKING', cap: number) => {
    if (cat === 'DRINKING') {
      if (cap === 5000) return 160000;
      if (cap === 10000) return 260000;
      return 450000;
    }
    if (cap === 5000) return 120000;
    if (cap === 10000) return 200000;
    return 360000;
  };

  const getPriceMinor = (cat: 'DRINKING' | 'NON_DRINKING', cap: number) =>
    matrixQuotes?.[`${cat}_${cap}`] ?? fallbackMinor(cat, cap);

  const calcBaseMinor = getPriceMinor(waterCategory, calcSize);
  const extraKm = Math.max(0, calcDistanceKm - 5);
  const extraKmChargeMinor = extraKm * 6000; // ₹60/km beyond 5 km
  const calcTotalMinor = calcBaseMinor + extraKmChargeMinor;

  return (
    <div className="bg-white pb-16">
      {/* Header Band */}
      <section className="border-b border-slate-200 bg-[#E3DCD2] py-12 text-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h1 className="text-3xl font-extrabold tracking-tight text-[#100C0D] sm:text-5xl">
            Water tanker prices — 5,000 to 20,000 litres
          </h1>
          <p className="mt-4 text-sm text-slate-600 sm:text-base">
            Fixed prices. No haggling at the gate. What you see is what you pay —{' '}
            {activeCity ? `live ${activeCity.name} rates` : 'live city rates'} calculated before you
            book.
          </p>

          {/* City Selector + Category Toggle */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
            {cities.length > 0 && (
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#100C0D] shadow-sm focus:border-[#013328] focus:outline-none"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setWaterCategory('DRINKING')}
                className={`rounded-lg px-6 py-2 text-sm font-semibold transition ${
                  waterCategory === 'DRINKING'
                    ? 'bg-[#013328] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#100C0D]'
                }`}
              >
                Drinking
              </button>
              <button
                type="button"
                onClick={() => setWaterCategory('NON_DRINKING')}
                className={`rounded-lg px-6 py-2 text-sm font-semibold transition ${
                  waterCategory === 'NON_DRINKING'
                    ? 'bg-[#013328] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#100C0D]'
                }`}
              >
                Non-drinking
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Pricing Cards */}
      <section className="mx-auto mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3">
          {CAPACITIES.map((cap) => {
            const meta = CAPACITY_META[cap];
            const isHighlighted = cap === 10000;
            const priceMinor = getPriceMinor(waterCategory, cap);
            return (
              <div
                key={cap}
                className={`relative flex flex-col justify-between rounded-2xl bg-white p-6 ${
                  isHighlighted
                    ? 'border-2 border-[#013328] shadow-md'
                    : 'border border-slate-200 shadow-sm'
                }`}
              >
                {meta.badge && (
                  <span className="absolute -top-3 left-5 rounded-full bg-[#013328] px-3 py-0.5 text-xs font-bold text-white">
                    {meta.badge}
                  </span>
                )}

                <div>
                  <p className="text-xs font-semibold text-slate-600">{meta.title}</p>
                  <p className="mt-2 text-4xl font-extrabold tracking-tight text-[#100C0D]">
                    {formatCurrencyMinor(priceMinor)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {waterCategory === 'DRINKING' ? 'Drinking water' : 'Non-drinking water'} · per
                    trip
                  </p>
                  <p className="mt-3 text-sm font-medium text-slate-700">{meta.subtitle}</p>

                  <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-xs text-slate-600">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Free base radius up to 5 km
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Instant or 2-hour scheduled slot
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-emerald-600" />
                      Live GPS tracking &amp; 4-digit gate PIN
                    </li>
                  </ul>
                </div>

                <Link
                  to={`/book?capacity=${cap}&category=${waterCategory}`}
                  className={`mt-6 block w-full rounded-xl py-2.5 text-center text-sm font-semibold transition ${
                    isHighlighted
                      ? 'bg-[#013328] text-white hover:bg-[#024738]'
                      : 'border border-[#013328] text-[#013328] hover:bg-[#E3DCD2]/60'
                  }`}
                >
                  Book {cap / 1000} KL
                </Link>
              </div>
            );
          })}
        </div>

        {/* All Prices at a Glance Table */}
        <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-[#100C0D]">All prices at a glance</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-3 pr-4">Tanker size</th>
                  <th className="py-3 pr-4">Drinking water</th>
                  <th className="py-3 pr-4">Non-drinking water</th>
                  <th className="py-3 pr-4">Best for</th>
                  <th className="py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {CAPACITIES.map((cap) => (
                  <tr key={cap}>
                    <td className="py-3.5 pr-4 font-bold text-[#100C0D]">{cap / 1000} KL</td>
                    <td className="py-3.5 pr-4 font-medium text-slate-800">
                      {formatCurrencyMinor(getPriceMinor('DRINKING', cap))}
                    </td>
                    <td className="py-3.5 pr-4 font-medium text-slate-800">
                      {formatCurrencyMinor(getPriceMinor('NON_DRINKING', cap))}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-600">{CAPACITY_META[cap].bestFor}</td>
                    <td className="py-3.5 text-right">
                      <Link
                        to={`/book?capacity=${cap}&category=${waterCategory}`}
                        className="inline-block rounded-lg border border-[#013328] px-3.5 py-1.5 text-xs font-semibold text-[#013328] hover:bg-[#E3DCD2]/60"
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

        {/* Interactive Distance Estimator + Peak & Refunds */}
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3DCD2]/60 text-[#013328]">
                <Navigation className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-[#100C0D]">Distance charge</h3>
            </div>
            <p className="mt-3 text-sm text-slate-600">
              Delivery is included up to 5 km from the supplier&apos;s filling point. Beyond that, a
              per-km charge applies transparently based on your zone pricing rule.
            </p>

            <div className="mt-5 rounded-xl bg-[#E3DCD2] p-5">
              <p className="text-xs font-bold text-[#013328]">Work out your price</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Size</label>
                  <select
                    value={calcSize}
                    onChange={(e) => setCalcSize(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#100C0D]"
                  >
                    {CAPACITIES.map((c) => (
                      <option key={c} value={c}>
                        {c / 1000} KL
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Distance (km)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={calcDistanceKm}
                    onChange={(e) => setCalcDistanceKm(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#100C0D]"
                  />
                </div>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-[#100C0D]">
                {formatCurrencyMinor(calcTotalMinor)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatCurrencyMinor(calcBaseMinor)} ({calcSize / 1000} KL{' '}
                {waterCategory === 'DRINKING' ? 'drinking' : 'non-drinking'}) +{' '}
                {formatCurrencyMinor(extraKmChargeMinor)} for {extraKm} km beyond 5 km
              </p>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <Sun className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-[#100C0D]">Summer peak pricing</h3>
              </div>
              <p className="mt-3 text-sm text-slate-600">
                During peak summer months when demand surges, a zone-level peak multiplier configured
                by our operations team may apply. It is always shown in your quote before you pay —
                never added at the gate.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <RefreshCw className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-[#100C0D]">Cancellations &amp; refunds</h3>
              </div>
              <p className="mt-3 text-sm text-slate-600">
                Cancel free of charge until a tanker is assigned. Advance payments are refunded to
                your original UPI/bank account in 2–3 working days.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export function SocietiesPage() {
  const [deliveriesPerWeek, setDeliveriesPerWeek] = useState<number>(2);
  const [tankerSize, setTankerSize] = useState<number>(20000);
  const [tankersPerDelivery, setTankersPerDelivery] = useState<number>(2);
  const [waterType, setWaterType] = useState<'DRINKING' | 'NON_DRINKING'>('DRINKING');

  const unitPriceMinor =
    waterType === 'DRINKING'
      ? tankerSize === 5000
        ? 160000
        : tankerSize === 10000
        ? 260000
        : 450000
      : tankerSize === 5000
      ? 120000
      : tankerSize === 10000
      ? 200000
      : 360000;

  const monthlyTrips = deliveriesPerWeek * 4 * tankersPerDelivery;
  const monthlyEstimateMinor = monthlyTrips * unitPriceMinor;

  const features = [
    {
      icon: RefreshCw,
      title: 'Recurring schedules',
      desc: 'Choose the days and slot once. Deliveries repeat every week until your committee changes them.',
    },
    {
      icon: Truck,
      title: 'Several tankers per slot',
      desc: 'Large blocks get 2, 3 or more tankers in the same slot so the society sump fills in one go.',
    },
    {
      icon: FileText,
      title: 'One monthly GST invoice',
      desc: 'No per-tanker cash headaches. The association gets one consolidated invoice with every trip listed.',
    },
    {
      icon: CalendarClock,
      title: 'Priority in summer',
      desc: "Your society's scheduled slots are held for you in peak months when tankers are hardest to find.",
    },
    {
      icon: ShieldCheck,
      title: 'Gate and security friendly',
      desc: 'Drivers carry the booking ID and verify your gate PIN — security can validate every tanker that enters.',
    },
    {
      icon: Headphones,
      title: 'A named contact',
      desc: 'Your facility manager gets a dedicated WhatsApp & phone contact for schedule changes and escalations.',
    },
  ];

  return (
    <div className="bg-white pb-16">
      <section className="border-b border-slate-200 bg-[#E3DCD2] py-12 text-center">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3DCD2] px-3 py-1 text-xs font-semibold text-[#013328]">
            <Building2 className="h-3.5 w-3.5" />
            For Apartments, Gated Communities &amp; Commercial Sites
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#100C0D] sm:text-5xl">
            Built for facility managers and associations
          </h1>
          <p className="mt-4 text-sm text-slate-600 sm:text-base">
            Reliable bulk water supply with verified tankers, scheduled slots, gate OTP security,
            and clean monthly billing.
          </p>
        </div>
      </section>

      <section className="mx-auto mt-12 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3DCD2]/60 text-[#013328]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#100C0D]">{f.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{f.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Monthly Bill Estimator */}
        <div className="mt-14 rounded-3xl border border-slate-200 bg-[#E3DCD2] p-6 sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="text-2xl font-extrabold text-[#100C0D] sm:text-3xl">
                Estimate your monthly water bill
              </h2>
              <p className="mt-3 text-sm text-slate-600">
                Adjust the plan to match your society. Final contract pricing is confirmed by our
                society operations team.
              </p>
              <ol className="mt-6 space-y-3 text-sm text-slate-700">
                <li className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#013328] text-xs font-bold text-white">
                    1
                  </span>
                  Share your flats, sump size and current usage
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#013328] text-xs font-bold text-white">
                    2
                  </span>
                  We propose days, slot and number of tankers
                </li>
                <li className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#013328] text-xs font-bold text-white">
                    3
                  </span>
                  Track every gate delivery with live GPS &amp; PIN
                </li>
              </ol>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
              <p className="text-xs font-semibold text-slate-600">Deliveries per week</p>
              <div className="mt-2 grid grid-cols-7 gap-2">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDeliveriesPerWeek(d)}
                    className={`rounded-xl border py-2 text-sm font-bold transition ${
                      deliveriesPerWeek === d
                        ? 'border-[#013328] bg-[#013328] text-white'
                        : 'border-slate-200 text-slate-700 hover:bg-[#F7F4EF]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tanker size
                  </label>
                  <select
                    value={tankerSize}
                    onChange={(e) => setTankerSize(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#100C0D]"
                  >
                    <option value={5000}>5 KL</option>
                    <option value={10000}>10 KL</option>
                    <option value={20000}>20 KL</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tankers per delivery
                  </label>
                  <select
                    value={tankersPerDelivery}
                    onChange={(e) => setTankersPerDelivery(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#100C0D]"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Water</label>
                  <select
                    value={waterType}
                    onChange={(e) => setWaterType(e.target.value as 'DRINKING' | 'NON_DRINKING')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-[#100C0D]"
                  >
                    <option value="DRINKING">Drinking</option>
                    <option value="NON_DRINKING">Non-drinking</option>
                  </select>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5">
                <div>
                  <p className="text-xs text-slate-500">
                    Estimated monthly total ({monthlyTrips} tankers/month)
                  </p>
                  <p className="text-3xl font-extrabold text-[#100C0D]">
                    {formatCurrencyMinor(monthlyEstimateMinor)}
                  </p>
                </div>
                <Link
                  to={`/book?type=SCHEDULED&category=${waterType}&capacity=${tankerSize}`}
                  className="rounded-xl bg-[#013328] px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#024738]"
                >
                  Schedule first delivery
                </Link>
              </div>
            </div>
          </div>
        </div>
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
      {/* Dark Navy Hero */}
      <section className="bg-[#100C0D] py-16 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <span className="inline-block rounded-full bg-[#E3DCD2]/600/20 px-3.5 py-1 text-xs font-semibold text-[#CC8B65]">
              For water tanker suppliers
            </span>
            <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              More trips for your tankers. Less running around.
            </h1>
            <p className="mt-4 max-w-xl text-base text-slate-300">
              Get orders from homes and societies near your base, assign your own tankers and
              drivers, and get paid every night — all from the TankerSeva Supplier App.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/contact"
                className="rounded-xl bg-[#E3DCD2]/600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#b97a54]"
              >
                Register as a supplier
              </Link>
              <a
                href="tel:+9118001028265"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800/70 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                <PhoneCall className="h-4 w-4 text-[#CC8B65]" />
                Call our partner team
              </a>
            </div>
          </div>

          {/* Mobile App Preview Card */}
          <div className="lg:col-span-5">
            <div className="mx-auto max-w-xs rounded-3xl border border-slate-700 bg-slate-900/90 p-5 shadow-2xl">
              <p className="text-[11px] font-medium text-slate-400">Supplier Mode</p>
              <p className="text-sm font-bold text-white">Your business</p>
              <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Accepting orders
              </div>

              <div className="mt-4 rounded-2xl bg-white p-4 text-[#100C0D]">
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-slate-100 bg-[#F7F4EF] p-2.5">
                    <p className="text-[10px] text-slate-500">Trips today</p>
                    <p className="text-sm font-bold text-[#100C0D]">4 active</p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-[#F7F4EF] p-2.5">
                    <p className="text-[10px] text-slate-500">Daily payout</p>
                    <p className="text-sm font-bold text-emerald-700">9 PM Auto</p>
                  </div>
                </div>

                <div className="mt-3 rounded-xl border-2 border-amber-400 bg-amber-50/40 p-3">
                  <p className="text-[10px] font-bold uppercase text-amber-700">New request</p>
                  <p className="mt-0.5 text-sm font-bold text-[#100C0D]">
                    Drinking water · your zone
                  </p>
                  <p className="text-xs text-slate-500">10 KL · Advance confirmed</p>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl bg-[#F7F4EF] p-3">
                  <div>
                    <p className="text-xs font-bold text-[#100C0D]">Your tanker</p>
                    <p className="text-[11px] text-slate-500">One active trip per driver</p>
                  </div>
                  <span className="rounded-full bg-[#E3DCD2] px-2.5 py-1 text-[11px] font-semibold text-[#013328]">
                    On the way
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits Grid */}
      <section className="mx-auto mt-14 max-w-6xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-extrabold text-[#100C0D] sm:text-3xl">
          Why suppliers join TankerSeva
        </h2>
        <div className="mt-7 grid gap-6 md:grid-cols-3">
          {benefits.map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3DCD2]/60 text-[#013328]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-[#100C0D]">{b.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{b.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
