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
import { WhoWeServeSection } from '../components/WhoWeServeSection';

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

  const { data: societyRes } = useQuery({
    queryKey: ['public-home-society', cityId],
    queryFn: () => api.societies.getProgram(cityId || undefined),
  });

  const catalog = catalogRes?.data;
  const tankers = catalog?.tankers ?? [];
  const societyProgram = societyRes?.data;

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#F6E9C8] pb-6 pt-5 sm:pb-12 sm:pt-10">
        {/* Right-aligned Hero Tanker Image (Background on both Mobile & Desktop) */}
        <div className="pointer-events-none absolute inset-0 lg:inset-y-0 lg:left-auto lg:right-0 lg:h-[460px] lg:w-[58%]">
          <img
            src="/tttt.png"
            alt="TankerSeva Water Tanker"
            className="h-full w-full object-cover object-center lg:object-right"
          />
          <div className="absolute inset-0 bg-[#F6E9C8]/80 lg:hidden" />
          <div className="hidden lg:block absolute inset-y-0 left-0 w-40 bg-gradient-to-r from-[#F6E9C8] via-[#F6E9C8]/75 to-transparent" />
          <div className="hidden lg:block absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#F6E9C8] via-[#F6E9C8]/60 to-transparent" />
          <div className="hidden lg:block absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#F6E9C8] via-[#F6E9C8]/60 to-transparent" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl">
            <div className="flex justify-center lg:justify-start">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#0F2752]/20 bg-[#EFE0B8]/95 px-3.5 py-1.5 text-xs font-semibold text-[#0F2752]">
                <ShieldCheck className="h-4 w-4 text-[#0F2752]" />
                {catalog?.feesSummary.serviceHoursLabel || 'Deliveries 6 AM – 11 PM, 7 days a week'}
              </span>
            </div>

            <h1 className="mt-5 text-4xl font-extrabold leading-[1.12] tracking-tight text-[#0F2752] sm:text-5xl">
              Water Tankers
              <br />
              On Demand,
              <br />
              <span className="text-[#0F2752]">
                Delivered On{' '}
                <span className="relative inline-block">
                  Time
                  <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
                </span>
              </span>
            </h1>

            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-600">
              Book verified 3,000 L, 6,000 L and 10,000 L water tankers for your home, society,
              construction or business with instant dispatch, scheduled slots, live tracking and
              secure Gate PIN.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-1.5 sm:flex sm:flex-nowrap sm:items-center sm:gap-2.5">
              <Link
                to={`/book?type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                className="inline-flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-[#0F2752] px-2 py-2.5 text-[10.5px] font-bold text-white shadow-sm transition hover:bg-[#0B2239] sm:w-auto sm:gap-1.5 sm:px-4 sm:py-3 sm:text-sm"
              >
                <Zap className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> Book Instant
              </Link>
              <Link
                to={`/book?type=SCHEDULED${cityId ? `&cityId=${cityId}` : ''}`}
                className="inline-flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#0F2752]/30 bg-white px-2 py-2.5 text-[10.5px] font-semibold text-[#0F2752] shadow-sm transition hover:bg-[#EFE0B8] sm:w-auto sm:gap-1.5 sm:px-4 sm:py-3 sm:text-sm"
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> Schedule
              </Link>
              <Link
                to="/suppliers?register=1"
                className="inline-flex w-full items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-[#0F2752]/40 bg-[#EFE0B8] px-2 py-2.5 text-[10.5px] font-bold text-[#0F2752] shadow-sm transition hover:bg-[#E5D2A4] sm:w-auto sm:gap-1.5 sm:px-4 sm:py-3 sm:text-sm"
              >
                <Truck className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> Apply Supplier
              </Link>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-[#0F2752] lg:justify-start lg:gap-6">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#0F2752]" /> Verified Tankers
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#0F2752]" /> Live Tracking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#0F2752]" /> Gate PIN Security
              </span>
            </div>
          </div>

          {/* Bottom 4 Quick Action Cards (2x2 compact grid on mobile) */}
          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-3.5 lg:grid-cols-4">
            <Link
              to={`/book?type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
              className="group flex flex-col justify-between gap-2 rounded-2xl border border-[#D4E8DC] bg-[#EBF6F0] p-3 transition hover:shadow-md sm:flex-row sm:items-start sm:gap-3 sm:p-4"
            >
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D7EFE1] text-[#0D4A33]">
                <Zap className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-[#142A24]">Instant Booking</h3>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  Get a tanker ASAP ({catalog?.instantDeliveryWindows[0] || 'Within 30 - 45 mins'}) with{' '}
                  {catalog?.feesSummary.instantAdvancePercent ?? 20}% online advance.
                </p>
              </div>
              <span className="mt-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0D4A33] shadow-sm transition group-hover:translate-x-0.5">
                →
              </span>
            </Link>

            <Link
              to={`/book?type=SCHEDULED${cityId ? `&cityId=${cityId}` : ''}`}
              className="group flex flex-col justify-between gap-2 rounded-2xl border border-[#F3E2C7] bg-[#FDF4E7] p-3 transition hover:shadow-md sm:flex-row sm:items-start sm:gap-3 sm:p-4"
            >
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBE7CC] text-[#C47626]">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-[#142A24]">Schedule Booking</h3>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  Reserve future dates &amp; flexible slots as per your need.
                </p>
              </div>
              <span className="mt-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#C47626] shadow-sm transition group-hover:translate-x-0.5">
                →
              </span>
            </Link>

            <Link
              to="/societies"
              className="group flex flex-col justify-between gap-2 rounded-2xl border border-[#D4E8DC] bg-[#EBF6F0] p-3 transition hover:shadow-md sm:flex-row sm:items-start sm:gap-3 sm:p-4"
            >
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D7EFE1] text-[#0D4A33]">
                <Building2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-[#142A24]">
                  Society, Hostels &amp; Corporate
                </h3>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  {societyProgram?.heroSubtitle ||
                    'Reliable bulk water supply for societies, hostels and businesses.'}
                </p>
              </div>
              <span className="mt-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#0D4A33] shadow-sm transition group-hover:translate-x-0.5">
                →
              </span>
            </Link>

            <Link
              to="/subscriptions"
              className="group flex flex-col justify-between gap-2 rounded-2xl border border-[#F3E2C7] bg-[#FDF4E7] p-3 transition hover:shadow-md sm:flex-row sm:items-start sm:gap-3 sm:p-4"
            >
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBE7CC] text-[#C47626]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-[#142A24]">Water Plans</h3>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  Choose from Basic, Smart and Premium plans with priority service &amp; GST billing.
                </p>
              </div>
              <span className="mt-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-[#C47626] shadow-sm transition group-hover:translate-x-0.5">
                →
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Live Tanker Catalog (Synced Directly from Admin Panel & MongoDB) */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold text-[#0F2752] sm:text-3xl">
              Available Water Tankers{' '}
              {catalog?.city ? (
                <>
                  in{' '}
                  <span className="relative inline-block text-[#0F2752]">
                    {catalog.city.name}
                    <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
                  </span>
                </>
              ) : (
                ''
              )}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Live pricing, Half &amp; Full load options, delivery time, and fees fetched directly
              from Admin Panel.
            </p>
          </div>

          <div className="hidden items-center gap-6 text-xs font-semibold text-slate-700 md:flex">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-[#0D4A33]" /> Live Pricing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#0D4A33]" /> Half &amp; Full Load
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[#0D4A33]" /> On-Time Delivery
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#0D4A33]" /> Secure &amp; Verified
            </span>
          </div>
        </div>

        <div className="mt-7 grid gap-6 md:grid-cols-3">
          {tankers.map((t) => {
            const isMostBooked =
              t.badge?.toUpperCase().includes('MOST') || t.badge?.toUpperCase().includes('POPULAR');
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#D4E8DC] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] shadow-sm transition hover:border-[#0D4A33]/40 hover:shadow-md"
              >
                <div>
                  <div className="relative m-3 mb-0 h-44 overflow-hidden rounded-xl bg-[#EBF6F0]">
                    <img
                      src={t.imageUrl || '/hero-tanker.png'}
                      alt={t.title}
                      className="h-full w-full object-cover"
                    />
                    {t.badge && (
                      <span
                        className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-bold text-white shadow ${
                          isMostBooked ? 'bg-[#B45309]' : 'bg-[#0D4A33]'
                        }`}
                      >
                        {t.badge}
                      </span>
                    )}
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#142A24] shadow-sm">
                      <Clock className="h-3 w-3 text-[#0D4A33]" /> {t.deliveryTimeLabel}
                    </span>
                  </div>

                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-extrabold text-[#142A24]">{t.title}</h3>
                      {t.supportsHalfTanker && (
                        <span className="shrink-0 rounded-full bg-[#E6F4EC] px-2.5 py-0.5 text-[10px] font-bold text-[#0D4A33]">
                          Half / Full
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-600">{t.subtitle}</p>
                    <p className="mt-1.5 text-xs text-slate-500">{t.description}</p>

                    <div className="mt-4 space-y-1.5 rounded-xl bg-[#F7FAF8] p-3.5 text-xs border border-[#E6EFEA]">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Full Tanker (incl. fee &amp; GST)</span>
                        <span className="font-extrabold text-[#142A24]">
                          {formatCurrencyMinor(t.fullTotalMinor)}
                        </span>
                      </div>
                      {t.supportsHalfTanker && t.halfTotalMinor !== undefined && (
                        <div className="flex justify-between">
                          <span className="text-slate-600">Half Tanker Option</span>
                          <span className="font-bold text-[#0D4A33]">
                            {formatCurrencyMinor(t.halfTotalMinor)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-[#E6EFEA] pt-1.5 text-[11px] text-slate-500">
                        <span>Platform Fee: {formatCurrencyMinor(t.platformFeeMinor)}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#0D4A33]" /> Free up to {t.freeDistanceKm} km
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 px-5 pb-5">
                  <Link
                    to={`/book?capacity=${t.capacityLiters}&type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                    className="flex-1 rounded-xl bg-[#0F2752] py-2.5 text-center text-xs font-bold text-white transition hover:bg-[#0F2752]"
                  >
                    {t.supportsHalfTanker ? 'Book Full Tanker →' : 'Book Now →'}
                  </Link>
                  {t.supportsHalfTanker && (
                    <Link
                      to={`/book?capacity=${t.capacityLiters}&variant=HALF&type=INSTANT${cityId ? `&cityId=${cityId}` : ''}`}
                      className="rounded-xl border border-[#0F2752]/30 bg-white px-4 py-2.5 text-center text-xs font-bold text-[#0F2752] transition hover:bg-[#F6E9C8]"
                    >
                      Book Half →
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Custom Quote & Calculator Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] px-6 py-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-extrabold text-[#0F2752]">
              Need a Custom Quote for Bulk Supply?
            </span>
            <span className="text-xs text-slate-600">
              Get a personalised quote for societies, commercial sites, and long-term supply.
            </span>
          </div>
          <Link
            to="/pricing"
            className="rounded-xl border border-[#0F2752]/25 bg-white px-4 py-2 text-xs font-bold text-[#0F2752] shadow-sm transition hover:bg-[#EFE0B8]"
          >
            Full Fee &amp; Distance Calculator →
          </Link>
        </div>
      </section>

      {/* Who We Serve */}
      <WhoWeServeSection />

      {/* Why Choose TankerSeva? (Matching Screenshot 2 Design) */}
      <section className="border-t border-[#E5D2A4] bg-[#F6E9C8] py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <div className="inline-flex items-center gap-3">
              <span className="hidden h-px w-10 bg-[#0F2752]/30 sm:block" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-4 py-1 text-xs font-bold text-[#0F2752]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F2752]" />
                Why Choose TankerSeva?
              </span>
              <span className="hidden h-px w-10 bg-[#0F2752]/30 sm:block" />
            </div>
            <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight text-[#0F2752] sm:text-4xl">
              A Reliable, Transparent &amp; Hassle-Free{' '}
              <span className="relative inline-block text-[#0F2752]">
                Water Delivery
                <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#D4AF37]" />
              </span>
            </h2>
          </div>

          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {/* Card 1: Live GPS & ETA Tracking */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-5 shadow-sm">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-[#E5D2A4] bg-white shadow-sm">
                <div className="relative flex flex-col items-center">
                  <MapPin className="h-8 w-8 text-emerald-600" />
                  <Truck className="mt-1 h-5 w-5 text-[#0F2752]" />
                </div>
              </div>
              <div className="relative z-10 flex-1">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <h3 className="text-base font-extrabold leading-snug text-[#0F2752]">
                    Live GPS &amp; ETA Tracking
                  </h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Track your assigned tanker in real time from dispatch to arrival on an interactive
                  live map.
                </p>
              </div>
              <div className="pointer-events-none absolute -bottom-3 -right-3 h-12 w-28 rounded-tl-full bg-emerald-500/20" />
              <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-emerald-400 to-green-600" />
            </div>

            {/* Card 2: 4-Digit OTP Delivery Proof */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-5 shadow-sm">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-[#E5D2A4] bg-white shadow-sm">
                <div className="flex flex-col items-center gap-1">
                  <span className="rounded-md bg-[#0F2752] px-2 py-0.5 font-mono text-xs font-bold tracking-widest text-white">
                    5286
                  </span>
                  <ShieldCheck className="h-7 w-7 text-amber-500" />
                </div>
              </div>
              <div className="relative z-10 flex-1">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                  <h3 className="text-base font-extrabold leading-snug text-[#0F2752]">
                    4-Digit OTP Delivery Proof
                  </h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Deliveries close only after your unique 4-digit Gate PIN is verified on-site.
                </p>
              </div>
              <div className="pointer-events-none absolute -bottom-3 -right-3 h-12 w-28 rounded-tl-full bg-amber-400/25" />
              <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-amber-400 to-orange-500" />
            </div>

            {/* Card 3: Transparent Advance & Balance */}
            <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-5 shadow-sm">
              <img
                src="/trust-wallet.jpg"
                alt="Transparent Advance & Balance"
                className="h-20 w-20 shrink-0 rounded-2xl object-cover mix-blend-multiply"
              />
              <div className="relative z-10 flex-1">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
                  <h3 className="text-base font-extrabold leading-snug text-[#0F2752]">
                    Transparent Advance &amp; Balance
                  </h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Pay {catalog?.feesSummary.instantAdvancePercent ?? 20}% online advance to confirm,
                  then settle remaining balance via UPI or cash.
                </p>
              </div>
              <div className="pointer-events-none absolute -bottom-3 -right-3 h-12 w-28 rounded-tl-full bg-sky-500/20" />
              <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-sky-400 to-blue-600" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
