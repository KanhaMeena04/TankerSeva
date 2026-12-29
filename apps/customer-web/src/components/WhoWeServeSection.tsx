import {
  Building,
  Building2,
  CalendarCheck,
  Clock,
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
  { icon: Building2, title: 'Residential Societies' },
  { icon: Building, title: 'Apartments & Complexes' },
  { icon: Hospital, title: 'Hospitals & Healthcare' },
  { icon: Home, title: 'Hostels' },
  { icon: Utensils, title: 'Hotels & Restaurants' },
  { icon: Users, title: 'PGs, Flats & Students' },
  { icon: Hammer, title: 'Construction Sites & Contractors' },
  { icon: Factory, title: 'Industries & Commercial Units' },
];

export function WhoWeServeSection() {
  return (
    <section className="border-t border-[#E5D2A4] bg-[#F6E9C8] py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFE0B8] px-4 py-1 text-xs font-bold text-[#0F2752]">
            Who We Serve
          </span>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F2752] sm:text-4xl">
            Bulk Water Supply for{' '}
            <span className="relative inline-block text-[#0F2752]">
              Every Major Need
              <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
            </span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600">
            Reliable and on-time water tanker supply for a wide range of residential, commercial and
            industrial needs — with 24×7 support and verified tankers.
          </p>
        </div>

        <div className="mt-9 overflow-hidden rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] shadow-sm">
          <div className="grid grid-cols-2 divide-x divide-y divide-[#E5D2A4]/70 sm:grid-cols-4">
            {SEGMENTS.map((seg) => {
              const Icon = seg.icon;
              return (
                <div
                  key={seg.title}
                  className="flex flex-col items-center justify-center p-4 text-center transition hover:bg-[#F6E9C8] sm:p-6"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFE0B8] text-[#0F2752] sm:h-14 sm:w-14">
                    <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>
                  <h3 className="mt-3 text-xs font-extrabold text-[#0F2752] sm:mt-3.5 sm:text-sm">
                    {seg.title}
                  </h3>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 rounded-2xl border border-[#E5D2A4] bg-white px-6 py-4 shadow-sm sm:grid-cols-4">
          <div className="flex items-center justify-center gap-2.5">
            <Clock className="h-5 w-5 text-[#0F2752]" />
            <div className="text-left">
              <p className="text-sm font-extrabold text-[#0F2752]">24×7</p>
              <p className="text-[11px] text-slate-600">Service Availability</p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#0F2752]" />
            <div className="text-left">
              <p className="text-sm font-extrabold text-[#0F2752]">Verified</p>
              <p className="text-[11px] text-slate-600">Water Tankers</p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <MapPin className="h-5 w-5 text-[#0F2752]" />
            <div className="text-left">
              <p className="text-sm font-extrabold text-[#0F2752]">City-wide</p>
              <p className="text-[11px] text-slate-600">Coverage</p>
            </div>
          </div>
          <div className="flex items-center justify-center gap-2.5">
            <CalendarCheck className="h-5 w-5 text-[#0F2752]" />
            <div className="text-left">
              <p className="text-sm font-extrabold text-[#0F2752]">On-time</p>
              <p className="text-[11px] text-slate-600">Bulk Deliveries</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
