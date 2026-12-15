import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Truck,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { api } from '../services/api';

export function HomePage() {
  const [cityId, setCityId] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['public-cities'],
    queryFn: () => api.cities.listPublic(),
  });
  const cities = citiesRes?.data ?? [];

  useEffect(() => {
    if (!cityId && cities.length > 0) {
      setCityId(cities[0].id);
    }
  }, [cities, cityId]);

  const { data: catalogRes } = useQuery({
    queryKey: ['public-home-catalog', cityId],
    queryFn: () => api.pricing.getCatalog(cityId ? { cityId } : undefined),
  });

  const { data: bannersRes } = useQuery({
    queryKey: ['public-cms-banners'],
    queryFn: () => api.cms.listPublic('BANNER'),
  });

  const { data: couponsRes } = useQuery({
    queryKey: ['public-coupons'],
    queryFn: () => api.cms.listPublicCoupons(),
  });

  const { data: societyRes } = useQuery({
    queryKey: ['public-home-society', cityId],
    queryFn: () => api.societies.getProgram(cityId || undefined),
  });

  const catalog = catalogRes?.data;
  const tankers = catalog?.tankers ?? [];
  const banners = bannersRes?.data ?? [];
  const coupons = couponsRes?.data ?? [];
  const societyProgram = societyRes?.data;

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#123456] via-[#0878C9] to-[#009F9A] py-14 text-white sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#F2FAFD]">
              <ShieldCheck className="h-4 w-4 text-[#D8F5F0]" />
              {catalog?.feesSummary.serviceHoursLabel || 'Fixed Upfront Pricing • Live GPS & Gate PIN'}
            </span>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl">
              Water Tankers On Demand, Delivered On Time
            </h1>
            <p className="mt-4 max-w-xl text-base text-[#F2FAFD]/90 sm:text-lg">
              Book verified 3,000 L, 6,000 L (Half / Full), and 10,000 L (Half / Full) water tankers
              with live Admin-configured city rates, instant dispatch or scheduled slots, and 4-digit
              Gate PIN security.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to={`/book?type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#009F9A] px-6 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-[#008681]"
              >
                <Zap className="h-4 w-4" /> Instant Booking
              </Link>
              <Link
                to={`/book?type=SCHEDULED${cityId ? `&cityId=${cityId}` : ''}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                <CalendarClock className="h-4 w-4" /> Schedule Booking
              </Link>
              <Link
                to="/business"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-semibold text-[#F2FAFD] transition hover:bg-white/20"
              >
                <Building2 className="h-4 w-4" /> Society, Hostels &amp; Corporate
              </Link>
              <Link
                to="/subscriptions"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-sm font-semibold text-[#F2FAFD] transition hover:bg-white/20"
              >
                Water Plans (Basic / Smart / Premium)
              </Link>
            </div>

            {cities.length > 0 && (
              <div className="mt-8 flex flex-wrap items-center gap-2 text-xs text-[#F2FAFD]">
                <MapPin className="h-4 w-4 text-[#D8F5F0]" />
                <span>City Rates:</span>
                {cities.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCityId(c.id)}
                    className={`rounded-lg px-3 py-1 font-semibold transition ${
                      cityId === c.id
                        ? 'bg-white text-[#0878C9]'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Quick Booking & Live Rate Preview Cards */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Link
              to={`/book?type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
              className="rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur transition hover:bg-white/15"
            >
              <Zap className="h-8 w-8 text-[#D8F5F0]" />
              <h3 className="mt-4 text-lg font-bold">Instant Booking</h3>
              <p className="mt-1.5 text-sm text-[#F2FAFD]/85">
                Get a tanker ASAP ({catalog?.instantDeliveryWindows[0] || '30 - 45 mins'}) with{' '}
                {catalog?.feesSummary.instantAdvancePercent ?? 20}% online advance.
              </p>
              <span className="mt-4 inline-block text-xs font-bold text-[#D8F5F0]">
                Book Instant →
              </span>
            </Link>

            <Link
              to={`/book?type=SCHEDULED${cityId ? `&cityId=${cityId}` : ''}`}
              className="rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur transition hover:bg-white/15"
            >
              <CalendarClock className="h-8 w-8 text-[#D8F5F0]" />
              <h3 className="mt-4 text-lg font-bold">Schedule Booking</h3>
              <p className="mt-1.5 text-sm text-[#F2FAFD]/85">
                Reserve future dates &amp; {catalog?.scheduledSlots.length ?? 0}+ dynamic slots
                configured for {catalog?.city.name || 'your city'}.
              </p>
              <span className="mt-4 inline-block text-xs font-bold text-[#D8F5F0]">
                Schedule Slot →
              </span>
            </Link>

            <div className="rounded-2xl border border-white/20 bg-white/10 p-6 backdrop-blur sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">
                    {societyProgram?.heroTitle || 'Society / Apartment Bulk Booking'}
                  </h3>
                  <p className="mt-1 text-sm text-[#F2FAFD]/85">
                    {societyProgram?.heroSubtitle ||
                      'Admin-approved priority recurring plans, consolidated monthly GST invoicing & summer protection.'}
                  </p>
                </div>
                <Link
                  to="/societies"
                  className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#0878C9] hover:bg-[#F2FAFD]"
                >
                  Explore Society Plans
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic CMS Banners & Coupons from Admin Panel */}
      {(banners.length > 0 || coupons.length > 0) && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8 space-y-6">
          {banners.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {banners.map((b) => (
                <Link
                  key={b.id}
                  to={`/book?type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm transition hover:border-[#0878C9]"
                >
                  <div>
                    {b.subtitle && (
                      <span className="inline-block rounded-full bg-[#D8F5F0] px-3 py-0.5 text-xs font-bold text-[#009F9A]">
                        {b.subtitle}
                      </span>
                    )}
                    <h3 className="mt-2 text-lg font-bold text-[#123456] group-hover:text-[#0878C9]">
                      {b.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">{b.body}</p>
                  </div>
                  {b.imageUrl && (
                    <img
                      src={b.imageUrl}
                      alt={b.title}
                      className="hidden h-20 w-24 shrink-0 rounded-xl object-cover sm:block"
                    />
                  )}
                </Link>
              ))}
            </div>
          )}

          {coupons.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#009F9A]/30 bg-[#D8F5F0]/70 px-4 py-2.5 text-xs"
                >
                  <span className="font-mono font-bold text-[#123456]">{c.code}</span>
                  <span className="ml-2 text-slate-700">{c.title}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Live Tanker Catalog (Synced Directly from Admin Panel & MongoDB) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#123456] sm:text-3xl">
              Available Water Tankers {catalog?.city ? `in ${catalog.city.name}` : ''}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Live pricing, Half &amp; Full load options, delivery time, and fees fetched directly
              from Admin Panel.
            </p>
          </div>
          <Link to="/pricing" className="text-sm font-bold text-[#0878C9] hover:underline">
            Full Fee &amp; Distance Calculator →
          </Link>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {tankers.map((t) => (
            <div
              key={t.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#D9E8EF] bg-white shadow-sm transition hover:border-[#0878C9] hover:shadow-md"
            >
              <div>
                <div className="relative h-44 bg-[#D8F5F0]">
                  {t.imageUrl ? (
                    <img src={t.imageUrl} alt={t.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Truck className="h-14 w-14 text-[#0878C9]" />
                    </div>
                  )}
                  {t.badge && (
                    <span className="absolute left-4 top-3 rounded-full bg-[#009F9A] px-3 py-1 text-[11px] font-bold text-white shadow">
                      {t.badge}
                    </span>
                  )}
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#123456]">
                    <Clock className="h-3 w-3 text-[#0878C9]" /> {t.deliveryTimeLabel}
                  </span>
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-[#123456]">{t.title}</h3>
                    {t.supportsHalfTanker && (
                      <span className="shrink-0 rounded-md bg-[#D8F5F0] px-2 py-0.5 text-[10px] font-bold text-[#009F9A]">
                        Half / Full
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#0878C9]">{t.subtitle}</p>
                  <p className="mt-2 text-xs text-slate-600">{t.description}</p>

                  <div className="mt-4 rounded-xl bg-[#F2FAFD] p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Full Tanker (incl. fee &amp; GST)</span>
                      <span className="font-extrabold text-[#123456]">
                        {formatCurrencyMinor(t.fullTotalMinor)}
                      </span>
                    </div>
                    {t.supportsHalfTanker && t.halfTotalMinor !== undefined && (
                      <div className="flex justify-between">
                        <span className="text-slate-600">Half Tanker Option</span>
                        <span className="font-bold text-[#0878C9]">
                          {formatCurrencyMinor(t.halfTotalMinor)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-[#D9E8EF]">
                      <span>Platform Fee: {formatCurrencyMinor(t.platformFeeMinor)}</span>
                      <span>Free up to {t.freeDistanceKm} km</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 flex gap-2">
                <Link
                  to={`/book?capacity=${t.capacityLiters}&type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                  className="flex-1 rounded-xl bg-[#009F9A] py-2.5 text-center text-xs font-bold text-white transition hover:bg-[#008681]"
                >
                  Book Now
                </Link>
                {t.supportsHalfTanker && (
                  <Link
                    to={`/book?capacity=${t.capacityLiters}&variant=HALF&type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                    className="rounded-xl border border-[#0878C9] px-3 py-2.5 text-center text-xs font-bold text-[#0878C9] hover:bg-[#F2FAFD]"
                  >
                    Book Half
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Trust Features */}
      <section className="border-t border-[#D9E8EF] bg-white py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-3 lg:px-8">
          {[
            {
              title: 'Live GPS & ETA Tracking',
              desc: 'Track your assigned tanker in real time from dispatch to arrival on an interactive live map.',
            },
            {
              title: '4-Digit OTP Delivery Proof',
              desc: 'Deliveries close only after your unique 4-digit Gate PIN is verified on-site.',
            },
            {
              title: 'Transparent Advance & Balance',
              desc: `Pay ${catalog?.feesSummary.instantAdvancePercent ?? 20}% online advance to confirm, then settle remaining balance via UPI or cash.`,
            },
          ].map((feat) => (
            <div key={feat.title} className="rounded-2xl border border-[#D9E8EF] bg-[#F2FAFD] p-6">
              <CheckCircle2 className="h-6 w-6 text-[#009F9A]" />
              <h3 className="mt-3 text-lg font-bold text-[#123456]">{feat.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
