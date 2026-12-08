import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { ADMIN_ROLES, type UserRole } from '@tankerseva/shared-constants';
import { adminApi } from '../services/api';

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('+91');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('CITY_ADMIN');
  const [selectedCityIds, setSelectedCityIds] = useState<string[]>([]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-brand-primary" />
        <h1 className="text-xl font-bold text-[#123456]">Admin Users & Role-Based Permissions</h1>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Mobile (+91...)" value={mobile} onChange={(e) => setMobile(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="password" minLength={8} placeholder="Password (min 8)" value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>{r.replace(/_/g, ' ')}</option>
            ))}
          </select>
        </div>

        {role === 'CITY_ADMIN' && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-600">Assign Cities:</span>
            {cities.map((c) => {
              const checked = selectedCityIds.includes(c.id);
              return (
                <label key={c.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedCityIds((prev) =>
                        checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                      )
                    }
                  />
                  <span>{c.name}</span>
                </label>
              );
            })}
          </div>
        )}

        <button type="submit" disabled={createMutation.isPending} className="rounded-xl bg-brand-primary px-5 py-2 text-sm font-semibold text-white">
          Create Admin Account
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Email / Mobile</th>
              <th className="px-4 py-3">Permissions</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {admins.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3 font-semibold text-[#123456]">{a.name}</td>
                <td className="px-4 py-3"><span className="rounded bg-[#D9E8EF] px-2 py-0.5 text-xs font-semibold text-brand-primary">{a.role}</span></td>
                <td className="px-4 py-3 text-xs text-slate-600">{a.email} · {a.mobile}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{a.permissions.length} granted</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleActiveMutation.mutate({ id: a.id, isActive: a.isActive })}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold ${a.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}
                  >
                    {a.isActive ? 'Active' : 'Disabled'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
