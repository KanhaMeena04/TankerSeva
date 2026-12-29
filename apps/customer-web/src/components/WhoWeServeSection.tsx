import {
  Building,
  Building2,
  CalendarCheck,
  Clock,
  Droplets,
  Factory,
  Hammer,
  Home,
  Hospital,
  MapPin,
  ShieldCheck,
  Users,
  Utensils,
} from 'lucide-react';

const SEGMENTS = [
  {
    icon: Building2,
    title: 'Residential Societies',
    desc: 'Regular and on-demand water supply for housing societies.',
    img: '/serve/societies.jpg',
    iconBg: 'bg-sky-100 text-sky-700',
    accentBar: 'from-sky-500 to-blue-600',
  },
  {
    icon: Building,
    title: 'Apartments & Complexes',
    desc: 'Bulk water delivery for apartments and townships.',
    img: '/serve/apartments.jpg',
    iconBg: 'bg-amber-100 text-amber-700',
    accentBar: 'from-amber-400 to-orange-500',
  },
  {
    icon: Hospital,
    title: 'Hospitals & Healthcare',
    desc: 'Reliable and hygienic water supply for hospitals and clinics.',
    img: '/serve/hospitals.jpg',
    iconBg: 'bg-emerald-100 text-emerald-700',
    accentBar: 'from-emerald-400 to-green-600',
  },
  {
    icon: Home,
    title: 'Hostels',
    desc: 'Timely water supply for student and working hostels.',
    img: '/serve/hostels.jpg',
    iconBg: 'bg-violet-100 text-violet-700',
    accentBar: 'from-violet-400 to-purple-600',
  },
  {
    icon: Utensils,
    title: 'Hotels & Restaurants',
    desc: 'Uninterrupted water supply for hotels, restaurants and cafés.',
    img: '/serve/hotels.jpg',
    iconBg: 'bg-rose-100 text-rose-700',
    accentBar: 'from-rose-400 to-red-500',
  },
  {
    icon: Users,
    title: 'PGs, Flats & Students',
    desc: 'Affordable and flexible water supply for PGs and rental flats.',
    img: '/serve/pgs.jpg',
    iconBg: 'bg-cyan-100 text-cyan-700',
    accentBar: 'from-cyan-400 to-sky-600',
  },
  {
    icon: Hammer,
    title: 'Construction Sites & Contractors',
    desc: 'Large-volume water delivery for construction and project sites.',
    img: '/serve/construction.jpg',
    iconBg: 'bg-yellow-100 text-yellow-700',
    accentBar: 'from-yellow-400 to-amber-600',
  },
  {
    icon: Factory,
    title: 'Industries & Commercial Units',
    desc: 'Bulk and continuous water supply for industrial and commercial use.',
    img: '/serve/industries.jpg',
    iconBg: 'bg-indigo-100 text-indigo-700',
    accentBar: 'from-indigo-400 to-purple-600',
  },
];

export function WhoWeServeSection() {
  return (
    <section className="relative z-10 border-t border-[#E5D2A4]/70 bg-transparent py-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="inline-flex items-center gap-3">
            <span className="hidden h-px w-10 bg-[#0F2752]/30 sm:block" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-4 py-1 text-xs font-bold text-[#0F2752]">
              <Droplets className="h-3.5 w-3.5 text-[#0F2752]" />
              Bulk Water Supply
            </span>
            <span className="hidden h-px w-10 bg-[#0F2752]/30 sm:block" />
          </div>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0F2752] sm:text-4xl">
            Bulk Water Supply for{' '}
            <span className="relative inline-block text-[#0F2752]">
              Every Major Need
              <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#D4AF37]" />
            </span>
          </h2>
          <p className="mx-auto mt-2.5 max-w-2xl text-sm text-slate-700">
            Reliable and on-time water tanker supply for a wide range of residential, commercial and
            industrial needs — with 24×7 support and verified tankers.
          </p>
        </div>

        {/* Mobile: Single-Line Continuous Marquee Loop */}
        <div className="mt-6 overflow-hidden py-1 sm:hidden">
          <style>{`
            @keyframes serve-marquee {
              0% { transform: translateX(0%); }
              100% { transform: translateX(-50%); }
            }
            .animate-serve-marquee {
              display: flex;
              width: max-content;
              animation: serve-marquee 26s linear infinite;
            }
            .animate-serve-marquee:hover {
              animation-play-state: paused;
            }
          `}</style>
          <div className="animate-serve-marquee gap-3">
            {[...SEGMENTS, ...SEGMENTS].map((seg, idx) => {
              const Icon = seg.icon;
              return (
                <div
                  key={`${seg.title}-m-${idx}`}
                  className="relative flex min-h-[136px] w-[250px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/55 p-3.5 shadow-sm backdrop-blur-md"
                >
                  <div className="relative z-10 max-w-[60%]">
                    <div className="flex items-start gap-2">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${seg.iconBg}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <h3 className="text-xs font-extrabold leading-snug text-[#0F2752]">
                        {seg.title}
                      </h3>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{seg.desc}</p>
                  </div>
                  <img
                    src={seg.img}
                    alt={seg.title}
                    className="pointer-events-none absolute bottom-1 right-0 h-[100px] w-[46%] object-contain object-right-bottom mix-blend-multiply"
                  />
                  <div className={`absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r ${seg.accentBar}`} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Tablet & Desktop: 8 Individual Segment Cards Grid */}
        <div className="mt-7 hidden gap-3.5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {SEGMENTS.map((seg) => {
            const Icon = seg.icon;
            return (
              <div
                key={seg.title}
                className="group relative flex min-h-[146px] flex-col justify-between overflow-hidden rounded-2xl border border-[#E5D2A4]/80 bg-[#FFFDF7]/55 p-4 shadow-sm backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-[#FFFDF7]/75 hover:shadow-md"
              >
                <div className="relative z-10 max-w-[60%]">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${seg.iconBg}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <h3 className="text-[13.5px] font-extrabold leading-snug text-[#0F2752]">
                      {seg.title}
                    </h3>
                  </div>
                  <p className="mt-2 text-[11.5px] leading-relaxed text-slate-600">{seg.desc}</p>
                </div>

                {/* Right-aligned Seamless Blended Illustration */}
                <img
                  src={seg.img}
                  alt={seg.title}
                  className="pointer-events-none absolute bottom-1 right-0 h-[118px] w-[48%] object-contain object-right-bottom mix-blend-multiply transition-transform duration-300 group-hover:scale-105"
                />

                {/* Bottom Colored Accent Strip */}
                <div
                  className={`absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r ${seg.accentBar}`}
                />
              </div>
            );
          })}
        </div>

        {/* Dark Navy Trust Bar */}
        <div className="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-[#0F2752] px-6 py-4 text-white shadow-md sm:grid-cols-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8C65B]/40 bg-[#E8C65B]/15 text-[#E8C65B]">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold">24×7</div>
              <div className="text-[11px] text-slate-300">Service Availability</div>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:border-l sm:border-white/15 sm:pl-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8C65B]/40 bg-[#E8C65B]/15 text-[#E8C65B]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold">Verified</div>
              <div className="text-[11px] text-slate-300">Water Tankers</div>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:border-l sm:border-white/15 sm:pl-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8C65B]/40 bg-[#E8C65B]/15 text-[#E8C65B]">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold">City-wide</div>
              <div className="text-[11px] text-slate-300">Coverage</div>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:border-l sm:border-white/15 sm:pl-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8C65B]/40 bg-[#E8C65B]/15 text-[#E8C65B]">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold">On-time</div>
              <div className="text-[11px] text-slate-300">Bulk Deliveries</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
