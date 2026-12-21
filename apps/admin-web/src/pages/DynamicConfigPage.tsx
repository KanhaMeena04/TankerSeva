import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Crown, Percent, Plus, Power, ShieldCheck } from 'lucide-react';
import { adminHttpClient as adminApi } from '../services/api';

type Tab = 'policy' | 'customer-plans' | 'supplier-plans' | 'recurring-jobs';

export function DynamicConfigPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('policy');

  const { data: policy } = useQuery({
    queryKey: ['admin-commercial-policy'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>>('/pricing/commercial-policy')).data,
  });

  const [policyForm, setPolicyForm] = useState({
    billingModel: 'PERCENT_COMMISSION',
    defaultCommissionPercent: '10',
    defaultFixedFeeMinor: '0',
  });

  useEffect(() => {
    if (policy) {
      setPolicyForm({
        billingModel: String(policy.billingModel ?? 'PERCENT_COMMISSION'),
        defaultCommissionPercent: String(policy.defaultCommissionPercent ?? 10),
        defaultFixedFeeMinor: String(policy.defaultFixedFeeMinor ?? 0),
      });
    }
  }, [policy]);

  const updatePolicy = useMutation({
    mutationFn: (payload: Record<string, unknown>) => adminApi.put('/pricing/commercial-policy', payload),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-commercial-policy'] }),
  });

  const { data: customerPlans = [] } = useQuery({
    queryKey: ['admin-customer-plans'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>[]>('/subscriptions/customer-plans')).data,
  });

  const { data: supplierPlans = [] } = useQuery({
    queryKey: ['admin-supplier-plans'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>[]>('/subscriptions/plans')).data,
  });

  const { data: recurringJobs = [] } = useQuery({
    queryKey: ['admin-recurring-jobs'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>[]>('/subscriptions/admin/recurring-jobs')).data,
  });

  const [custForm, setCustForm] = useState({
    name: '',
    code: '',
    tier: 'SMART',
    priceMinor: '29900',
    durationDays: '30',
    deliveryDiscountPercent: '10',
    allowRecurringSchedules: true,
  });

  const createCustPlan = useMutation({
    mutationFn: (payload: Record<string, unknown>) => adminApi.post('/subscriptions/customer-plans', payload),
    onSuccess: () => {
      setCustForm({ ...custForm, name: '', code: '' });
      void queryClient.invalidateQueries({ queryKey: ['admin-customer-plans'] });
    },
  });

  const toggleCustPlan = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.patch(`/subscriptions/customer-plans/${id}`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customer-plans'] }),
  });

  const [supForm, setSupForm] = useState({
    name: '',
    code: '',
    priceMinor: '99900',
    duration: 'MONTHLY',
    durationDays: '30',
    commissionPercent: '5',
    zeroCommissionQuota: '20',
    priorityBoost: '2',
  });

  const createSupPlan = useMutation({
    mutationFn: (payload: Record<string, unknown>) => adminApi.post('/subscriptions/plans', payload),
    onSuccess: () => {
      setSupForm({ ...supForm, name: '', code: '' });
      void queryClient.invalidateQueries({ queryKey: ['admin-supplier-plans'] });
    },
  });

  const toggleSupPlan = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.patch(`/subscriptions/plans/${id}`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-supplier-plans'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#123456]">Dynamic Commercial & Plan Configuration</h1>
          <p className="text-sm text-[#64748B]">
            Control commercial billing models, customer & supplier subscription plans, and recurring scheduler jobs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 rounded-xl border border-[#D9E8EF] bg-white p-1">
          {[
            { id: 'policy', label: 'Commercial Policy', icon: Percent },
            { id: 'customer-plans', label: 'Customer Plans', icon: Crown },
            { id: 'supplier-plans', label: 'Supplier Plans', icon: ShieldCheck },
            { id: 'recurring-jobs', label: 'Recurring Jobs', icon: CalendarClock },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active ? 'bg-[#0878C9] text-white' : 'text-[#123456] hover:bg-[#F2FAFD]'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'policy' && (
        <div className="max-w-xl rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-[#123456]">Global Commercial Billing Policy</h2>
          <div className="space-y-3 text-sm">
            <div>
              <label className="text-xs font-semibold text-[#64748B]">Billing Model</label>
              <select
                className="mt-1 w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
                value={policyForm.billingModel}
                onChange={(e) => setPolicyForm({ ...policyForm, billingModel: e.target.value })}
              >
                <option value="PERCENT_COMMISSION">Percentage Commission</option>
                <option value="FIXED_BOOKING_FEE">Fixed Booking Fee</option>
                <option value="SUBSCRIPTION_REDUCED_FEE">Subscription + Reduced Fee</option>
                <option value="NEGOTIATED_CONTRACT">Negotiated B2B Contract Fee</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#64748B]">Default Commission (%)</label>
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
                  value={policyForm.defaultCommissionPercent}
                  onChange={(e) => setPolicyForm({ ...policyForm, defaultCommissionPercent: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#64748B]">Fixed Platform Fee (paise)</label>
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
                  value={policyForm.defaultFixedFeeMinor}
                  onChange={(e) => setPolicyForm({ ...policyForm, defaultFixedFeeMinor: e.target.value })}
                />
              </div>
            </div>
            <button
              disabled={updatePolicy.isPending}
              onClick={() =>
                updatePolicy.mutate({
                  billingModel: policyForm.billingModel,
                  defaultCommissionPercent: Number(policyForm.defaultCommissionPercent),
                  defaultFixedFeeMinor: Number(policyForm.defaultFixedFeeMinor),
                })
              }
              className="rounded-xl bg-[#009F9A] px-5 py-2.5 text-sm font-bold text-white"
            >
              {updatePolicy.isPending ? 'Saving...' : 'Save Commercial Policy'}
            </button>
          </div>
        </div>
      )}

      {tab === 'customer-plans' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm space-y-3 text-sm">
            <h2 className="text-lg font-bold text-[#123456]">Create Customer Plan</h2>
            <input
              placeholder="Plan Name (e.g. Smart Monthly)"
              className="w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
            />
            <input
              placeholder="Code (e.g. SMART_30)"
              className="w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
              value={custForm.code}
              onChange={(e) => setCustForm({ ...custForm, code: e.target.value })}
            />
            <select
              className="w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
              value={custForm.tier}
              onChange={(e) => setCustForm({ ...custForm, tier: e.target.value })}
            >
              <option value="BASIC">BASIC</option>
              <option value="SMART">SMART</option>
              <option value="PREMIUM">PREMIUM</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Price (paise)"
                className="rounded-xl border border-[#D9E8EF] px-3 py-2"
                value={custForm.priceMinor}
                onChange={(e) => setCustForm({ ...custForm, priceMinor: e.target.value })}
              />
              <input
                type="number"
                placeholder="Discount %"
                className="rounded-xl border border-[#D9E8EF] px-3 py-2"
                value={custForm.deliveryDiscountPercent}
                onChange={(e) => setCustForm({ ...custForm, deliveryDiscountPercent: e.target.value })}
              />
            </div>
            <button
              disabled={createCustPlan.isPending}
              onClick={() =>
                createCustPlan.mutate({
                  ...custForm,
                  priceMinor: Number(custForm.priceMinor),
                  durationDays: Number(custForm.durationDays),
                  deliveryDiscountPercent: Number(custForm.deliveryDiscountPercent),
                  benefits: [`${custForm.deliveryDiscountPercent}% delivery discount`],
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#009F9A] py-2.5 font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Create Customer Plan
            </button>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-bold text-[#123456]">Customer Plans ({customerPlans.length})</h2>
            <div className="space-y-3">
              {customerPlans.map((p) => (
                <div key={String(p.id)} className="flex items-center justify-between rounded-xl border border-[#D9E8EF] p-4">
                  <div>
                    <p className="font-bold text-[#123456]">{String(p.name)} ({String(p.tier)})</p>
                    <p className="text-xs text-[#64748B]">
                      ₹{(Number(p.priceMinor) / 100).toLocaleString('en-IN')} / {String(p.durationDays)}d •{' '}
                      {String(p.deliveryDiscountPercent)}% off
                    </p>
                  </div>
                  <button
                    onClick={() => toggleCustPlan.mutate({ id: String(p.id), isActive: !p.isActive })}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      p.isActive ? 'bg-[#D8F5F0] text-[#009F9A]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" /> {p.isActive ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'supplier-plans' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm space-y-3 text-sm">
            <h2 className="text-lg font-bold text-[#123456]">Create Supplier Plan</h2>
            <input
              placeholder="Plan Name (e.g. Growth Partner)"
              className="w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
            />
            <input
              placeholder="Code (e.g. GROWTH_M)"
              className="w-full rounded-xl border border-[#D9E8EF] px-3 py-2"
              value={supForm.code}
              onChange={(e) => setSupForm({ ...supForm, code: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Price (paise)"
                className="rounded-xl border border-[#D9E8EF] px-3 py-2"
                value={supForm.priceMinor}
                onChange={(e) => setSupForm({ ...supForm, priceMinor: e.target.value })}
              />
              <input
                type="number"
                placeholder="Commission %"
                className="rounded-xl border border-[#D9E8EF] px-3 py-2"
                value={supForm.commissionPercent}
                onChange={(e) => setSupForm({ ...supForm, commissionPercent: e.target.value })}
              />
            </div>
            <button
              disabled={createSupPlan.isPending}
              onClick={() =>
                createSupPlan.mutate({
                  ...supForm,
                  priceMinor: Number(supForm.priceMinor),
                  durationDays: Number(supForm.durationDays),
                  commissionPercent: Number(supForm.commissionPercent),
                  zeroCommissionQuota: Number(supForm.zeroCommissionQuota),
                  priorityBoost: Number(supForm.priorityBoost),
                  benefits: [`${supForm.zeroCommissionQuota} zero-commission bookings`],
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#009F9A] py-2.5 font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Create Supplier Plan
            </button>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-bold text-[#123456]">Supplier Plans ({supplierPlans.length})</h2>
            <div className="space-y-3">
              {supplierPlans.map((p) => (
                <div key={String(p.id)} className="flex items-center justify-between rounded-xl border border-[#D9E8EF] p-4">
                  <div>
                    <p className="font-bold text-[#123456]">{String(p.name)} ({String(p.code)})</p>
                    <p className="text-xs text-[#64748B]">
                      ₹{(Number(p.priceMinor) / 100).toLocaleString('en-IN')} • {String(p.commissionPercent)}% comm. •{' '}
                      {String(p.zeroCommissionQuota)} free quota
                    </p>
                  </div>
                  <button
                    onClick={() => toggleSupPlan.mutate({ id: String(p.id), isActive: !p.isActive })}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      p.isActive ? 'bg-[#D8F5F0] text-[#009F9A]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" /> {p.isActive ? 'Active' : 'Inactive'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'recurring-jobs' && (
        <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-[#123456]">Recurring Schedule Worker Jobs ({recurringJobs.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D9E8EF] text-xs uppercase text-[#64748B]">
                  <th className="py-3 pr-4">Frequency</th>
                  <th className="py-3 pr-4">Next Run</th>
                  <th className="py-3 pr-4">Generated</th>
                  <th className="py-3 pr-4">Retries</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9E8EF]">
                {recurringJobs.map((j) => (
                  <tr key={String(j.id)}>
                    <td className="py-3 pr-4 font-semibold text-[#123456]">{String(j.frequency)}</td>
                    <td className="py-3 pr-4 text-xs text-[#64748B]">
                      {j.nextRunAt ? new Date(String(j.nextRunAt)).toLocaleString() : '—'}
                    </td>
                    <td className="py-3 pr-4">{String(j.deliveriesGenerated ?? 0)}</td>
                    <td className="py-3 pr-4">{String(j.retryCount ?? 0)}</td>
                    <td className="py-3">
                      <span className="rounded-full bg-[#D8F5F0] px-2.5 py-1 text-xs font-semibold text-[#009F9A]">
                        {String(j.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
