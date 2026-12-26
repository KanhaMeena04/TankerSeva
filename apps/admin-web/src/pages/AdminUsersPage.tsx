import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Crown,
  Eye,
  Headphones,
  KeyRound,
  Layers,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Truck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { ADMIN_ROLES, type UserRole } from '@tankerseva/shared-constants';
import { PageHeader, StatCard, StatusPill, type PillTone } from '../components/AdminUi';
import { adminApi } from '../services/api';

const RBAC_LEGEND: {
  label: string;
  desc: string;
  tone: PillTone;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    label: 'Super Admin',
    desc: 'Full system access to all modules and cities',
    tone: 'green',
    icon: Crown,
  },
  {
    label: 'City Admin',
    desc: 'Manage operations, users and suppliers for assigned city',
    tone: 'blue',
    icon: Building2,
  },
  {
    label: 'Operations Admin',
    desc: 'Bookings, dispatch, fleet and daily operations',
    tone: 'purple',
    icon: Truck,
  },
  {
    label: 'Finance Admin',
    desc: 'Wallets, settlements, commissions and payouts',
    tone: 'amber',
    icon: Wallet,
  },
  {
    label: 'Support Admin',
    desc: 'Handle customer & supplier support tickets',
    tone: 'blue',
    icon: Headphones,
  },
  {
    label: 'Viewer',
    desc: 'Read-only access to reports and basic data',
    tone: 'slate',
    icon: Eye,
  },
];

const AVATAR_TONES = [
  'bg-[#DCFCE7] text-[#15803D]',
  'bg-[#DBEAFE] text-[#1D4ED8]',
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#FEF3C7] text-[#B45309]',
  'bg-[#FEE2E2] text-[#B91C1C]',
];

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('+91');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('CITY_ADMIN');
  const [selectedCityIds, setSelectedCityIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');

  const { data: usersRes } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => adminApi.admin.listAdminUsers(),
  });

  const { data: citiesRes } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.createAdminUser({
        name,
        mobile,
        email,
        password,
        role,
        assignedCityIds: role === 'CITY_ADMIN' ? selectedCityIds : [],
      }),
    onSuccess: () => {
      setName('');
      setEmail('');
      setPassword('');
      setSelectedCityIds([]);
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (u: { id: string; isActive: boolean }) =>
      adminApi.admin.updateAdminUser(u.id, { isActive: !u.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const cities = citiesRes?.data ?? [];
  const admins = usersRes?.data ?? [];
  const activeAdmins = admins.filter((a) => a.isActive).length;
  const maxPermissions = admins.reduce((m, a) => Math.max(m, a.permissions.length), 0);

  const q = search.trim().toLowerCase();
  const filtered = admins.filter((a) =>
    !q ? true : `${a.name} ${a.email} ${a.mobile} ${a.role}`.toLowerCase().includes(q)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Admin Users & RBAC"
        subtitle="Manage admin users, roles and role-based permissions (RBAC) across cities and operations."
        icon={ShieldCheck}
        breadcrumb="Admin Users & RBAC"
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total Admins" value={admins.length} tone="green" icon={Users} compact />
        <StatCard
          label="Active Admins"
          value={activeAdmins}
          tone="blue"
          icon={CheckCircle2}
          compact
        />
        <StatCard label="Roles" value={ADMIN_ROLES.length} tone="amber" icon={Layers} compact />
        <StatCard
          label="Cities Assigned"
          value={cities.length}
          tone="purple"
          icon={MapPin}
          compact
        />
        <StatCard
          label="Permissions"
          value={maxPermissions}
          tone="rose"
          icon={KeyRound}
          compact
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Create Admin Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-7"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-[#059669]" />
            <h2 className="text-sm font-extrabold text-[#0F172A]">Create Admin Account</h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                required
                placeholder="e.g. Rahul Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mobile Number *
              </label>
              <input
                required
                placeholder="+91 98765 43210"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email Address *
              </label>
              <input
                required
                type="email"
                placeholder="admin@tankerseva.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Password *</label>
              <input
                required
                type="password"
                minLength={8}
                placeholder="Min 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Role *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              >
                {ADMIN_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {role === 'CITY_ADMIN' && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#F4F8F6] px-3.5 py-2.5 text-xs">
              <span className="font-bold text-slate-700">Assign Cities:</span>
              {cities.map((c) => {
                const checked = selectedCityIds.includes(c.id);
                return (
                  <label key={c.id} className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCityIds((prev) =>
                          checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className="accent-[#064E3B]"
                    />
                    <span>{c.name}</span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
            >
              <Plus className="h-3.5 w-3.5" /> Create Admin Account
            </button>
            <button
              type="button"
              onClick={() => {
                setName('');
                setMobile('+91');
                setEmail('');
                setPassword('');
                setSelectedCityIds([]);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </form>

        {/* RBAC Roles Legend Card */}
        <div className="rounded-2xl border border-[#CBEAD9] bg-gradient-to-br from-[#F2FCF6] to-[#EAFBF1] p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#059669]" />
            <h2 className="text-sm font-extrabold text-[#0F172A]">Roles &amp; Permissions (RBAC)</h2>
          </div>

          <div className="mt-3 space-y-2.5">
            {RBAC_LEGEND.map((item) => (
              <div key={item.label} className="flex items-center gap-3">
                <div className="w-32 shrink-0">
                  <StatusPill label={item.label} tone={item.tone} dot={false} />
                </div>
                <span className="text-[11px] font-medium text-slate-600">{item.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Admins Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3F0] px-5 py-3.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email or mobile..."
            className="w-72 max-w-full rounded-xl border border-[#DCE6E2] bg-[#F8FBFA] px-3.5 py-2 text-xs"
          />
          <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-bold text-[#15803D]">
            {filtered.length} Admins
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
              <tr>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Name</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Role</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Email / Mobile</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Permissions</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                <th className="border border-[#B4CABF] px-4 py-3 font-bold">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a, idx) => {
                const initials = (a.name || 'A')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <tr key={a.id} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                            AVATAR_TONES[idx % AVATAR_TONES.length]
                          }`}
                        >
                          {initials}
                        </div>
                        <span className="font-bold text-[#0F172A]">{a.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        label={a.role.replace(/_/g, ' ')}
                        tone={a.role === 'SUPER_ADMIN' ? 'green' : 'blue'}
                        dot={false}
                      />
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      <div className="flex items-center gap-1">
                        <Mail className="h-3 w-3 text-slate-400" /> {a.email}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1">
                        <Phone className="h-3 w-3 text-slate-400" /> {a.mobile}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <KeyRound className="h-3 w-3 text-slate-400" />
                        {a.permissions.length} granted
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill
                        label={a.isActive ? 'Active' : 'Disabled'}
                        tone={a.isActive ? 'green' : 'rose'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          toggleActiveMutation.mutate({ id: a.id, isActive: a.isActive })
                        }
                        className="rounded-lg border border-[#DCE6E2] bg-white px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {a.isActive ? 'Disable' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
