import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Calendar,
  CheckCircle2,
  Crown,
  IndianRupee,
  Plus,
  RefreshCw,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { StatCard } from '../components/AdminUi';
import { adminApi, adminHttpClient } from '../services/api';
import { useAdminAuthStore } from '../store/authStore';

function RingGauge({
  label,
  percent,
  color,
  subtitle,
  icon: Icon,
}: {
  label: string;
  percent: number;
  color: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <svg className="h-28 w-28 -rotate-90 transform" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#E5ECE9"
            strokeWidth="8"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Icon className="mb-0.5 h-4 w-4 text-slate-500" />
          <span className="text-[10px] font-semibold text-slate-500">{label}</span>
          <span className="text-lg font-extrabold leading-tight text-[#0F172A]">{clamped}%</span>
        </div>
      </div>
      <div className="mt-2 text-[11px] font-medium text-slate-500">{subtitle}</div>
    </div>
  );
}

export function DashboardPage() {
  const user = useAdminAuthStore((s) => s.user);
  const [cityId, setCityId] = useState('');
  const [bookingType, setBookingType] = useState('');

  const { data: citiesRes } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });

  const { data: dashRes, isLoading } = useQuery({
    queryKey: ['admin-dashboard', cityId, bookingType],
    queryFn: () =>
      adminApi.admin.getDashboard({
        cityId: cityId || undefined,
        bookingType: bookingType || undefined,
      }),
  });

  const { data: gapRes } = useQuery({
    queryKey: ['admin-supply-demand-gaps', cityId],
    queryFn: () =>
      adminHttpClient.get<{
        zoneGaps: Array<{
          zoneId: string;
          zoneName: string;
          cityName: string;
          demandCount: number;
          onlineSuppliers: number;
          isGap: boolean;
        }>;
        cityGaps: Array<{
          cityId: string;
          cityName: string;
          demandCount: number;
          onlineSuppliers: number;
          isGap: boolean;
        }>;
        totalOnlineSuppliers: number;
        totalActiveDemand: number;
      }>('/analytics/supply-demand-gaps'),
  });
  const criticalGaps = (gapRes?.data?.zoneGaps ?? []).filter((g) => g.isGap);
  const cityGapAlerts = (gapRes?.data?.cityGaps ?? []).filter((g) => g.isGap);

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

  const firstName = (user?.name || 'Admin').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const donutData = [
    { name: 'Fleet Ready', value: availableTankers || 1, display: availableTankers, pct: Math.round(fleetAvailRate), color: '#059669' },
    { name: 'Cancelled', value: cancelledBookings, display: cancelledBookings, pct: Math.round(cancelRate), color: '#EF4444' },
    { name: 'In Progress', value: activeDeliveries, display: activeDeliveries, pct: totalOrderVolume ? Math.round((activeDeliveries / totalOrderVolume) * 100) : 0, color: '#CBD5E1' },
    { name: 'Completed', value: completedBookings, display: completedBookings, pct: Math.round(completionRate), color: '#94A3B8' },
  ];

  const financeRows = [
    {
      label: 'Platform Commission',
      value: formatCurrencyMinor(kpis.platformRevenueMinor ?? 0),
      icon: IndianRupee,
      badge: 'bg-[#DBEAFE] text-[#2563EB]',
    },
    {
      label: 'Supplier Payables',
      value: formatCurrencyMinor(kpis.supplierPayablesMinor ?? 0),
      icon: Wallet,
      badge: 'bg-[#DCFCE7] text-[#15803D]',
    },
    {
      label: 'Processed Refunds',
      value: formatCurrencyMinor(kpis.refundsMinor ?? 0),
      icon: RefreshCw,
      badge: 'bg-[#FEE2E2] text-[#DC2626]',
    },
    {
      label: 'Active Subscriptions',
      value: String(kpis.activeSubscriptionsCount ?? 0),
      icon: Crown,
      badge: 'bg-[#FEF3C7] text-[#D97706]',
    },
  ];

  const chartData = cityBreakdown.map((c) => ({
    cityName: c.cityName,
    bookings: c.bookings,
    gbvInr: Math.round(c.gbvMinor / 100),
  }));

  const barColors = ['#047857', '#4ADE80', '#10B981', '#065F46', '#34D399'];

  return (
    <div className="space-y-5">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            {greeting}, {firstName} <span aria-hidden="true">👋</span>
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            Here&apos;s what&apos;s happening with TankerSeva today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-500" />
            <select
              value={cityId}
              onChange={(e) => setCityId(e.target.value)}
              className="rounded-xl border border-[#DCE6E2] bg-white py-2 pl-9 pr-3 text-xs font-semibold text-slate-700"
            >
              <option value="">All Assigned Cities</option>
              {(citiesRes?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <select
            value={bookingType}
            onChange={(e) => setBookingType(e.target.value)}
            className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="">All Booking Types</option>
            <option value="INSTANT">Instant</option>
            <option value="SCHEDULED">Scheduled</option>
          </select>

          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#053E2F]"
          >
            <Plus className="h-4 w-4" />
            Create Booking
          </Link>
        </div>
      </div>

      {/* Supply-Demand Gap Alert Banner */}
      {(criticalGaps.length > 0 || cityGapAlerts.length > 0) && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <div className="font-extrabold">
            Supply-Demand Gap Alert: Active customer bookings with 0 online verified tankers!
          </div>
          <div className="mt-1 flex flex-wrap gap-2">
            {criticalGaps.map((g) => (
              <span
                key={g.zoneId}
                className="rounded-full bg-white px-2.5 py-1 font-bold text-rose-700 shadow-sm"
              >
                {g.zoneName} ({g.cityName}): {g.demandCount} demand · 0 online tankers
              </span>
            ))}
            {cityGapAlerts.map((c) => (
              <span
                key={c.cityId}
                className="rounded-full bg-white px-2.5 py-1 font-bold text-rose-700 shadow-sm"
              >
                {c.cityName}: {c.demandCount} demand · 0 online tankers
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Supply-Demand Gap Alert Banner */}
      {(criticalGaps.length > 0 || cityGapAlerts.length > 0) && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <div className="font-extrabold">
            Supply-Demand Gap Alert: Active customer bookings with 0 online verified tankers!
          </div>
          <div className="mt-1 flex flex-wrap gap-2">
            {criticalGaps.map((g) => (
              <span
                key={g.zoneId}
                className="rounded-full bg-white px-2.5 py-1 font-bold text-rose-700 shadow-sm"
              >
                {g.zoneName} ({g.cityName}): {g.demandCount} demand · 0 online tankers
              </span>
            ))}
            {cityGapAlerts.map((c) => (
              <span
                key={c.cityId}
                className="rounded-full bg-white px-2.5 py-1 font-bold text-rose-700 shadow-sm"
              >
                {c.cityName}: {c.demandCount} demand · 0 online tankers
              </span>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl border border-[#E2EAE6] bg-white p-12 text-center text-sm text-slate-400">
          Loading dashboard metrics...
        </div>
      ) : (
        <>
          {/* Row 1: 4 Pastel KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Customers"
              value={totalCustomers.toLocaleString('en-IN')}
              badge={`${kpis.todayBookings ?? 0} today`}
              sub={`${kpis.todayBookings ?? 0} bookings today`}
              tone="green"
              icon={Users}
            />
            <StatCard
              label="Completed Orders"
              value={completedBookings.toLocaleString('en-IN')}
              badge={`${Math.round(completionRate)}%`}
              sub={`${activeDeliveries} active deliveries now`}
              tone="blue"
              icon={CheckCircle2}
            />
            <StatCard
              label="Pending Suppliers"
              value={pendingSuppliers.toLocaleString('en-IN')}
              badge={`${kpis.totalSuppliers ?? 0} total`}
              sub={`${kpis.totalSuppliers ?? 0} total suppliers`}
              tone="amber"
              icon={Truck}
            />
            <StatCard
              label="Cancelled Orders"
              value={cancelledBookings.toLocaleString('en-IN')}
              badge={`${Math.round(cancelRate)}%`}
              sub={`${kpis.instantBookings ?? 0} instant / ${kpis.scheduledBookings ?? 0} scheduled`}
              tone="rose"
              icon={XCircle}
            />
          </div>

          {/* Row 2: Booking Overview Donut | Key Performance Rings | Finance & Fleet Snapshot */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Booking Overview */}
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-4">
              <h2 className="text-sm font-extrabold text-[#0F172A]">Booking Overview</h2>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 sm:flex-nowrap">
                <div className="relative h-40 w-40 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData.filter((d) => d.value > 0)}
                        dataKey="value"
                        innerRadius={48}
                        outerRadius={68}
                        paddingAngle={2}
                        strokeWidth={0}
                      >
                        {donutData
                          .filter((d) => d.value > 0)
                          .map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[11px] font-medium text-slate-500">Total</span>
                    <span className="text-2xl font-extrabold text-[#0F172A]">
                      {totalOrderVolume || availableTankers}
                    </span>
                    <span className="text-[10px] font-medium text-slate-400">Bookings</span>
                  </div>
                </div>

                <div className="w-full space-y-2.5">
                  {donutData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-slate-600">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium">{item.name}</span>
                      </div>
                      <span className="font-bold text-[#0F172A]">
                        {item.display}{' '}
                        <span className="font-medium text-slate-400">({item.pct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Key Performance */}
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-5">
              <h2 className="text-sm font-extrabold text-[#0F172A]">Key Performance</h2>
              <div className="mt-4 grid grid-cols-3 gap-3">
                <RingGauge
                  label="Delivery Rate"
                  percent={completionRate}
                  color="#64748B"
                  icon={Truck}
                  subtitle={`${completedBookings} of ${totalOrderVolume} orders`}
                />
                <RingGauge
                  label="Fleet Ready"
                  percent={fleetAvailRate}
                  color="#059669"
                  icon={Truck}
                  subtitle={`${availableTankers} of ${totalTankers} tankers`}
                />
                <RingGauge
                  label="Cancel Rate"
                  percent={cancelRate}
                  color="#EF4444"
                  icon={XCircle}
                  subtitle={`${cancelledBookings} cancelled`}
                />
              </div>
            </div>

            {/* Finance & Fleet Snapshot */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-3">
              <h2 className="text-sm font-extrabold text-[#0F172A]">Finance &amp; Fleet Snapshot</h2>
              <div className="mt-3 space-y-2.5">
                {financeRows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${row.badge}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <span className="truncate text-xs font-medium text-slate-600">
                          {row.label}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-[#0F172A]">
                        {row.value}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl bg-[#E8F6EE] px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#059669]">
                    <Truck className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-bold text-[#0F2A1F]">Fleet Ready / Total</span>
                </div>
                <span className="text-sm font-extrabold text-[#064E3B]">
                  {availableTankers} / {totalTankers}
                </span>
              </div>
            </div>
          </div>

          {/* Row 3: City-Wise Bar Chart + Gross Booking Value Area Chart */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-7">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A]">
                  City-Wise Booking Performance
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Live booking volume and gross booking value (₹) across active cities
                </p>
              </div>
              <div className="mt-4 h-60 w-full">
                {chartData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    No city performance data available yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 20, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5ECE9" vertical={false} />
                      <XAxis
                        dataKey="cityName"
                        tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val: number) => `₹${val.toLocaleString('en-IN')}`}
                        contentStyle={{
                          borderRadius: '12px',
                          borderColor: '#DCE6E2',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="gbvInr" name="GBV (₹)" radius={[8, 8, 0, 0]} maxBarSize={120}>
                        {chartData.map((entry, idx) => (
                          <Cell
                            key={entry.cityName}
                            fill={barColors[idx % barColors.length]}
                          />
                        ))}
                        <LabelList
                          dataKey="gbvInr"
                          position="top"
                          formatter={(val: number) => `₹${val.toLocaleString('en-IN')}`}
                          style={{ fontSize: 12, fontWeight: 700, fill: '#0F172A' }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-[#0F172A]">Gross Booking Value</div>
                  <div className="mt-1 text-3xl font-extrabold tracking-tight text-[#0F172A]">
                    {formatCurrencyMinor(kpis.grossBookingValueMinor ?? 0)}
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                    <TrendingUp className="h-3 w-3" /> Live
                  </span>
                  <div className="mt-1 text-[10px] font-medium text-slate-400">
                    across {chartData.length} active {chartData.length === 1 ? 'city' : 'cities'}
                  </div>
                </div>
              </div>
              <div className="mt-4 h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="gbvFillEmerald" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="cityName" hide />
                    <Tooltip
                      formatter={(val: number) => `₹${val.toLocaleString('en-IN')}`}
                      contentStyle={{
                        borderRadius: '12px',
                        borderColor: '#DCE6E2',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="gbvInr"
                      stroke="#059669"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#fff', stroke: '#059669', strokeWidth: 2 }}
                      fillOpacity={1}
                      fill="url(#gbvFillEmerald)"
                      name="GBV (₹)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
