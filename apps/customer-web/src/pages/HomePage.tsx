import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  CheckCircle2,
  Droplets,
  MapPin,
  ShieldCheck,
  Truck,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { TANKER_CAPACITIES } from '@tankerseva/shared-constants';
import { api } from '../services/api';

export function HomePage() {
  const { data: citiesRes } = useQuery({
    queryKey: ['public-cities'],
    queryFn: () => api.cities.listPublic(),
  });

  const { data: bannersRes } = useQuery({
    queryKey: ['public-cms-banners'],
    queryFn: () => api.cms.listPublic('BANNER'),
  });

  const { data: couponsRes } = useQuery({
    queryKey: ['public-coupons'],
    queryFn: () => api.cms.listPublicCoupons(),
  });

  const cities = citiesRes?.data ?? [];
  const banners = bannersRes?.data ?? [];
  const coupons = couponsRes?.data ?? [];

  return (
    <div>
      {/* Hero */}
      <section className="bg-gradient-to-br from-[#123456] via-[#0878C9] to-[#012A21] py-16 text-white sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-[#D9E8EF]">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Fixed Prices • Zero-Mix Fleet Guarantee
            </span>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl">
              Pure Water Tankers, Delivered On Time Across Cities
            </h1>
            <p className="mt-4 max-w-xl text-base text-[#D9E8EF] sm:text-lg">
              Book drinking or non-drinking water tankers from 5,000L to 20,000L with fixed upfront
              pricing, instant or scheduled slots, live GPS tracking, and 4-digit gate PIN delivery.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/book?type=INSTANT"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-600"
              >
                <Zap className="h-4 w-4" /> Book Tanker Now
              </Link>
              <Link
                to="/pricing"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                View Live Prices
              </Link>
              <Link
                to="/societies"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3.5 text-sm font-semibold text-[#D9E8EF] transition hover:bg-white/10"
              >
                <CalendarClock className="h-4 w-4" /> For Societies
              </Link>
            </div>
            {cities.length > 0 && (
              <div className="mt-8 flex flex-wrap items-center gap-2 text-xs text-[#D9E8EF]">
                <MapPin className="h-4 w-4 text-[#0878C9]" />
                <span>Serving:</span>
                {cities.map((c) => (
                  <span key={c.id} className="rounded-md bg-white/15 px-2.5 py-1 font-medium">
                    {c.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur">
              <Droplets className="h-8 w-8 text-[#0878C9]" />
              <h3 className="mt-4 text-lg font-bold">Drinking Water</h3>
              <p className="mt-1.5 text-sm text-[#D9E8EF]">
                Dedicated food-grade tankers verified for potable residential, apartment & event supply.
              </p>
              <Link
                to="/book?category=DRINKING"
                className="mt-4 inline-block text-xs font-bold text-emerald-300 hover:underline"
              >
                Book Drinking Water →
              </Link>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur">
              <Truck className="h-8 w-8 text-amber-300" />
              <h3 className="mt-4 text-lg font-bold">Non-Drinking Water</h3>
              <p className="mt-1.5 text-sm text-[#D9E8EF]">
                High-capacity tankers for construction, landscaping, cooling towers, and utility needs.
              </p>
              <Link
                to="/book?category=NON_DRINKING"
                className="mt-4 inline-block text-xs font-bold text-emerald-300 hover:underline"
              >
                Book Non-Drinking →
              </Link>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur sm:col-span-2">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">Need Both Drinking & Non-Drinking?</h3>
                  <p className="mt-1 text-sm text-[#D9E8EF]">
                    Place one combined order with separate tankers, independent tracking & separate OTP verification. Never mixed.
                  </p>
                </div>
                <Link
                  to="/book?category=BOTH"
                  className="shrink-0 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#0878C9]"
                >
                  Book Both
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capacities */}
      {(banners.length > 0 || coupons.length > 0) && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8 space-y-6">
          {banners.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {banners.map((b) => (
                <div key={b.id} className="rounded-2xl border border-[#0878C9]/40 bg-[#D9E8EF]/60 p-6">
                  {b.subtitle && (
                    <span className="inline-block rounded-full bg-[#D9E8EF] px-3 py-0.5 text-xs font-bold text-[#0878C9]">
                      {b.subtitle}
                    </span>
                  )}
                  <h3 className="mt-2 text-lg font-bold text-[#123456]">{b.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{b.body}</p>
                </div>
              ))}
            </div>
          )}
          {coupons.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {coupons.map((c) => (
                <div key={c.id} className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs">
                  <span className="font-mono font-bold text-emerald-800">{c.code}</span>
                  <span className="ml-2 text-emerald-900">{c.title}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Capacities */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#123456] sm:text-3xl">
            Standardized Tanker Capacities
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Select the exact volume you need—configured dynamically per city and service zone.
          </p>
        </div>
        <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {TANKER_CAPACITIES.map((cap) => (
            <Link
              key={cap.code}
              to={`/book?capacity=${cap.liters}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm transition hover:border-[#0878C9] hover:shadow-md"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-[#0878C9]">
                {cap.label}
              </div>
              <div className="mt-2 text-2xl font-extrabold text-[#123456]">
                {cap.liters.toLocaleString('en-IN')} L
              </div>
              <div className="mt-3 text-xs font-medium text-[#0878C9]">Book Capacity →</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Trust Features */}
      <section className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-3 lg:px-8">
          {[
            {
              title: 'Live GPS & ETA Tracking',
              desc: 'Track your assigned tanker in real time from dispatch to arrival on an interactive live view.',
            },
            {
              title: '4-Digit OTP Delivery Proof',
              desc: 'Deliveries close only after your unique 4-digit OTP is verified on-site with GPS timestamp.',
            },
            {
              title: 'Flexible Advance & Balance',
              desc: 'Pay configured advance online to confirm, then settle remaining balance via online gateway or cash/UPI.',
            },
          ].map((feat) => (
            <div key={feat.title} className="rounded-2xl border border-slate-100 bg-[#F2FAFD] p-6">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              <h3 className="mt-3 text-lg font-bold text-[#123456]">{feat.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
