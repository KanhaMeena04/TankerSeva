import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Clock,
  Crown,
  IndianRupee,
  RefreshCw,
  ShieldAlert,
  Truck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { adminApi } from '../services/api';

function DonutGaugeCard({
  title,
  percent,
  color,
  subtitle,
}: {
  title: string;
  percent: number;
  color: string;
  subtitle: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
      <div className="w-full text-left text-sm font-bold text-slate-800">{title}</div>
      <div className="relative my-4 flex h-32 w-32 items-center justify-center">
        <svg className="h-32 w-32 -rotate-90 transform" viewBox="0 0 108 108">
          <circle
            cx="54"
            cy="54"
            r={radius}
            fill="none"
            stroke="#EEF2F6"
            strokeWidth="10"
          />
          <circle
            cx="54"
            cy="54"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-semibold" style={{ color }}>
            {title.split(' ')[0]}
          </span>
          <span className="text-lg font-extrabold text-[#100C0D]">{clamped}%</span>
        </div>
      </div>
      <div className="text-center text-xs font-medium text-slate-500">{subtitle}</div>
    </div>
  );
}

export function DashboardPage() {
  const [cityId, setCityId] = useState('');
  const [bookingType, setBookingType] = useState('');
  const [waterCategory, setWaterCategory] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });

  const { data: dashRes, isLoading } = useQuery({
    queryKey: ['admin-dashboard', cityId, bookingType, waterCategory],
    queryFn: () =>
      adminApi.admin.getDashboard({
        cityId: cityId || undefined,
        bookingType: bookingType || undefined,
        waterCategory: waterCategory || undefined,
      }),
  });

  const kpis = dashRes?.data.kpis ?? {};
  const cityBreakdown = dashRes?.data.cityBreakdown ?? [];

  const totalCustomers = kpis.totalCustomers ?? 0;
  const completedBookings = kpis.completedBookings ?? 0;
  const pendingSuppliers = kpis.pendingSuppliers ?? 0;
  const cancelledBookings = kpis.cancelledBookings ?? 0;
  const activeDeliveries = kpis.activeDeliveries ?? 0;
  const availableTankers = kpis.availableTankers ?? 0;
  const totalTankers = kpis.totalTankers ?? 0;

  const totalOrderVolume = completedBookings + cancelledBookings + activeDeliveries;
  const completionRate = totalOrderVolume > 0 ? (completedBookings / totalOrderVolume) * 100 : 0;
  const cancelRate = totalOrderVolume > 0 ? (cancelledBookings / totalOrderVolume) * 100 : 0;
  const fleetAvailRate = totalTankers > 0 ? (availableTankers / totalTankers) * 100 : 0;

  const primaryCards = [
    {
      label: 'Total Customers',
      value: totalCustomers.toLocaleString('en-IN'),
      sub: `${kpis.todayBookings ?? 0} bookings today`,
      icon: Users,
      iconBg: 'bg-[#E3DCD2]/70 text-[#013328]',
      subColor: 'text-emerald-600',
    },
    {
      label: 'Completed Orders',
      value: completedBookings.toLocaleString('en-IN'),
      sub: `${activeDeliveries} active deliveries now`,
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      subColor: 'text-emerald-600',
    },
    {
      label: 'Pending Suppliers',
      value: pendingSuppliers.toLocaleString('en-IN'),
      sub: `${kpis.totalSuppliers ?? 0} total suppliers`,
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
      subColor: 'text-amber-600',
    },
    {
      label: 'Cancelled Orders',
      value: cancelledBookings.toLocaleString('en-IN'),
      sub: `${kpis.instantBookings ?? 0} instant / ${kpis.scheduledBookings ?? 0} scheduled`,
      icon: XCircle,
      iconBg: 'bg-rose-50 text-rose-600',
      subColor: 'text-rose-600',
    },
  ];

  const financeRows = [
    {
      label: 'Platform Commission',
      value: formatCurrencyMinor(kpis.platformRevenueMinor ?? 0),
      icon: IndianRupee,
      badge: 'bg-[#E3DCD2]/70 text-[#013328]',
    },
    {
      label: 'Supplier Payables',
      value: formatCurrencyMinor(kpis.supplierPayablesMinor ?? 0),
      icon: Wallet,
      badge: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Processed Refunds',
      value: formatCurrencyMinor(kpis.refundsMinor ?? 0),
      icon: RefreshCw,
      badge: 'bg-rose-50 text-rose-600',
    },
    {
      label: 'Active Subscriptions',
      value: String(kpis.activeSubscriptionsCount ?? 0),
      icon: Crown,
      badge: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Fleet Ready / Total',
      value: `${availableTankers} / ${totalTankers}`,
      icon: Truck,
      badge: 'bg-[#E3DCD2]/60 text-[#CC8B65]',
    },
  ];

  const chartData = cityBreakdown.map((c) => ({
    cityName: c.cityName,
    bookings: c.bookings,
    gbvInr: Math.round(c.gbvMinor / 100),
  }));

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={cityId}
            onChange={(e) => setCityId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Assigned Cities</option>
            {(citiesRes?.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={bookingType}
            onChange={(e) => setBookingType(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Booking Types</option>
            <option value="INSTANT">Instant</option>
            <option value="SCHEDULED">Scheduled</option>
          </select>

          <select
            value={waterCategory}
            onChange={(e) => setWaterCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Water Categories</option>
            <option value="DRINKING">Drinking Water</option>
            <option value="NON_DRINKING">Non-Drinking Water</option>
            <option value="BOTH">Both</option>
          </select>
        </div>

        {(cityId || bookingType || waterCategory) && (
          <button
            type="button"
            onClick={() => {
              setCityId('');
              setBookingType('');
              setWaterCategory('');
            }}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Reset Filters
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center text-sm text-slate-400">
          Loading Control Tower metrics...
        </div>
      ) : (
        <>
          {/* Row 1: 2x2 KPI Cards + Operations & Finance Summary */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
              {primaryCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition hover:shadow-md"
                  >
                    <div
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${card.iconBg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="mt-4 text-xs font-medium text-slate-500">{card.label}</div>
                    <div className="mt-1 text-3xl font-extrabold tracking-tight text-[#100C0D]">
                      {card.value}
                    </div>
                    <div className={`mt-2 text-xs font-medium ${card.subColor}`}>{card.sub}</div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
                <h2 className="text-sm font-bold text-[#100C0D]">Finance &amp; Fleet Snapshot</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <ShieldAlert className="h-3 w-3" /> Live
                </span>
              </div>
              <div className="mt-3 divide-y divide-slate-100">
                {financeRows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <div key={row.label} className="flex items-center justify-between py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-xl ${row.badge}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <span className="text-xs font-semibold text-slate-600">{row.label}</span>
                      </div>
                      <span className="text-sm font-bold text-[#100C0D]">{row.value}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: 3 Donut Gauges + Gross Booking Value Area Chart */}
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            <DonutGaugeCard
              title="Delivery Rate"
              percent={completionRate}
              color="#013328"
              subtitle={`${completedBookings} completed of ${totalOrderVolume} orders`}
            />
            <DonutGaugeCard
              title="Fleet Ready Rate"
              percent={fleetAvailRate}
              color="#CC8B65"
              subtitle={`${availableTankers} available of ${totalTankers} tankers`}
            />
            <DonutGaugeCard
              title="Cancel Rate"
              percent={cancelRate}
              color="#F43F5E"
              subtitle={`${cancelledBookings} cancelled bookings`}
            />

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
              <div>
                <div className="text-xs font-medium text-slate-500">Gross Booking Value</div>
                <div className="mt-1 text-2xl font-extrabold tracking-tight text-[#100C0D]">
                  {formatCurrencyMinor(kpis.grossBookingValueMinor ?? 0)}
                </div>
              </div>
              <div className="mt-3 h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="gbvFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#CC8B65" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#CC8B65" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="cityName" hide />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="gbvInr"
                      stroke="#CC8B65"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#gbvFill)"
                      name="GBV (₹)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 3: City-Wise Performance Bar Chart */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#100C0D]">
                  City-Wise Booking Performance
                </h2>
                <p className="text-xs text-slate-500">
                  Live booking volume and gross booking value (₹) across active cities
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="cityName" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar
                    dataKey="bookings"
                    fill="#013328"
                    name="Bookings"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="gbvInr"
                    fill="#10B981"
                    name="GBV (₹)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
