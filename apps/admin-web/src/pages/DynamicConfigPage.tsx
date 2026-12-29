import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Crown, Percent, Plus, Power, ShieldCheck, Trash2 } from 'lucide-react';
import { PageHeader, StatusPill } from '../components/AdminUi';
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
    driverOnTimeBonusEnabled: true,
    driverOnTimeBonusInr: '25',
    urgentDispatchEnabled: true,
    urgentDispatchFeeInr: '150',
    backhaulEnabled: true,
    backhaulRadiusKm: '3',
    priorityEarlyAccessSeconds: '30',
  });

  useEffect(() => {
    if (policy) {
      setPolicyForm({
        billingModel: String(policy.billingModel ?? 'PERCENT_COMMISSION'),
        defaultCommissionPercent: String(policy.defaultCommissionPercent ?? 10),
        defaultFixedFeeMinor: String(policy.defaultFixedFeeMinor ?? 0),
        driverOnTimeBonusEnabled: policy.driverOnTimeBonusEnabled !== false,
        driverOnTimeBonusInr: String(Math.round(Number(policy.driverOnTimeBonusMinor ?? 2500) / 100)),
        urgentDispatchEnabled: policy.urgentDispatchEnabled !== false,
        urgentDispatchFeeInr: String(Math.round(Number(policy.urgentDispatchFeeMinor ?? 15000) / 100)),
        backhaulEnabled: policy.backhaulEnabled !== false,
        backhaulRadiusKm: String(policy.backhaulRadiusKm ?? 3),
        priorityEarlyAccessSeconds: String(policy.priorityEarlyAccessSeconds ?? 30),
      });
    }
  }, [policy]);

  const updatePolicy = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminApi.put('/pricing/commercial-policy', payload),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-commercial-policy'] }),
  });

  const { data: customerPlans = [] } = useQuery({
    queryKey: ['admin-customer-plans'],
    queryFn: async () =>
      (await adminApi.get<Record<string, unknown>[]>('/subscriptions/customer-plans')).data,
  });

  const { data: supplierPlans = [] } = useQuery({
    queryKey: ['admin-supplier-plans'],
    queryFn: async () =>
      (await adminApi.get<Record<string, unknown>[]>('/subscriptions/plans')).data,
  });

  const { data: recurringJobs = [] } = useQuery({
    queryKey: ['admin-recurring-jobs'],
    queryFn: async () =>
      (await adminApi.get<Record<string, unknown>[]>('/subscriptions/admin/recurring-jobs')).data,
  });

  const [custForm, setCustForm] = useState({
    name: '',
    code: '',
    tier: 'SMART',
    priceInr: '',
    durationDays: '30',
    deliveryDiscountPercent: '',
    targetPlatform: 'BOTH',
    allowRecurringSchedules: true,
  });
  const [configToast, setConfigToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setConfigToast(msg);
    setTimeout(() => setConfigToast(null), 3500);
  };

  const createCustPlan = useMutation({
    mutationFn: (payload: Record<string, unknown>) =>
      adminApi.post('/subscriptions/customer-plans', payload),
    onSuccess: () => {
      setCustForm({ ...custForm, name: '', code: '', priceInr: '', deliveryDiscountPercent: '' });
      showToast('Customer plan created!');
      void queryClient.invalidateQueries({ queryKey: ['admin-customer-plans'] });
    },
    onError: (err) => showToast(`Error: ${(err as { message?: string })?.message || 'Failed'}`),
  });

  const toggleCustPlan = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.patch(`/subscriptions/customer-plans/${id}`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customer-plans'] }),
  });

  const deleteCustPlan = useMutation({
    mutationFn: (id: string) => adminApi.delete(`/subscriptions/customer-plans/${id}`),
    onSuccess: () => {
      showToast('Customer plan deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin-customer-plans'] });
    },
  });

  const [supForm, setSupForm] = useState({
    name: '',
    code: '',
    priceInr: '',
    duration: 'MONTHLY',
    durationDays: '30',
    commissionPercent: '',
    zeroCommissionQuota: '',
    priorityBoost: '2',
  });

  const createSupPlan = useMutation({
    mutationFn: (payload: Record<string, unknown>) => adminApi.post('/subscriptions/plans', payload),
    onSuccess: () => {
      setSupForm({ ...supForm, name: '', code: '', priceInr: '', commissionPercent: '', zeroCommissionQuota: '' });
      showToast('Supplier plan created!');
      void queryClient.invalidateQueries({ queryKey: ['admin-supplier-plans'] });
    },
    onError: (err) => showToast(`Error: ${(err as { message?: string })?.message || 'Failed'}`),
  });

  const toggleSupPlan = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.patch(`/subscriptions/plans/${id}`, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-supplier-plans'] }),
  });

  const deleteSupPlan = useMutation({
    mutationFn: (id: string) => adminApi.delete(`/subscriptions/plans/${id}`),
    onSuccess: () => {
      showToast('Supplier plan deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin-supplier-plans'] });
    },
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Commercial & Plans"
        subtitle="Control commercial billing models, customer & supplier subscription plans, and recurring scheduler jobs."
        icon={Crown}
        breadcrumb="Commercial & Plans"
      />

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'policy' as const, label: 'Commercial Policy', icon: Percent },
          { id: 'customer-plans' as const, label: 'Customer Plans', icon: Crown },
          { id: 'supplier-plans' as const, label: 'Supplier Plans', icon: ShieldCheck },
          { id: 'recurring-jobs' as const, label: 'Recurring Jobs', icon: CalendarClock },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'policy' && (
        <div className="max-w-xl space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card">
          <h2 className="text-sm font-extrabold text-[#0F172A]">Global Commercial Billing Policy</h2>
          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700">Billing Model</label>
              <select
                className="mt-1 w-full rounded-xl px-3 py-2"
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
                <label className="font-semibold text-slate-700">Default Commission (%)</label>
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl px-3 py-2"
                  value={policyForm.defaultCommissionPercent}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, defaultCommissionPercent: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700">Fixed Platform Fee (paise)</label>
                <input
                  type="number"
                  className="mt-1 w-full rounded-xl px-3 py-2"
                  value={policyForm.defaultFixedFeeMinor}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, defaultFixedFeeMinor: e.target.value })
                  }
                />
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={policyForm.driverOnTimeBonusEnabled}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, driverOnTimeBonusEnabled: e.target.checked })
                  }
                />
                Driver On-Time Bonus
              </label>
              <input
                type="number"
                disabled={!policyForm.driverOnTimeBonusEnabled}
                placeholder="Bonus ₹ (e.g. 25)"
                className="w-full rounded-xl px-3 py-2"
                value={policyForm.driverOnTimeBonusInr}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, driverOnTimeBonusInr: e.target.value })
                }
              />

              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={policyForm.urgentDispatchEnabled}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, urgentDispatchEnabled: e.target.checked })
                  }
                />
                SOS Urgent Dispatch Fee
              </label>
              <input
                type="number"
                disabled={!policyForm.urgentDispatchEnabled}
                placeholder="Urgent Fee ₹ (e.g. 150)"
                className="w-full rounded-xl px-3 py-2"
                value={policyForm.urgentDispatchFeeInr}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, urgentDispatchFeeInr: e.target.value })
                }
              />

              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={policyForm.backhaulEnabled}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, backhaulEnabled: e.target.checked })
                  }
                />
                Backhaul Match Radius (km)
              </label>
              <input
                type="number"
                disabled={!policyForm.backhaulEnabled}
                placeholder="Radius km (e.g. 3)"
                className="w-full rounded-xl px-3 py-2"
                value={policyForm.backhaulRadiusKm}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, backhaulRadiusKm: e.target.value })
                }
              />

              <div className="flex items-center font-semibold text-slate-700">
                Subscription Early-Access (sec)
              </div>
              <input
                type="number"
                placeholder="Seconds (0 = off)"
                className="w-full rounded-xl px-3 py-2"
                value={policyForm.priorityEarlyAccessSeconds}
                onChange={(e) =>
                  setPolicyForm({ ...policyForm, priorityEarlyAccessSeconds: e.target.value })
                }
              />
            </div>

            <button
              type="button"
              disabled={updatePolicy.isPending}
              onClick={() => {
                updatePolicy.mutate({
                  billingModel: policyForm.billingModel,
                  defaultCommissionPercent: Number(policyForm.defaultCommissionPercent),
                  defaultFixedFeeMinor: Number(policyForm.defaultFixedFeeMinor),
                  driverOnTimeBonusEnabled: policyForm.driverOnTimeBonusEnabled,
                  driverOnTimeBonusMinor: Math.max(0, Math.round(Number(policyForm.driverOnTimeBonusInr || 0) * 100)),
                  urgentDispatchEnabled: policyForm.urgentDispatchEnabled,
                  urgentDispatchFeeMinor: Math.max(0, Math.round(Number(policyForm.urgentDispatchFeeInr || 0) * 100)),
                  backhaulEnabled: policyForm.backhaulEnabled,
                  backhaulRadiusKm: Math.max(0.5, Number(policyForm.backhaulRadiusKm || 3)),
                  priorityEarlyAccessSeconds: Math.max(0, Math.round(Number(policyForm.priorityEarlyAccessSeconds || 0))),
                });
                showToast('Commercial Policy & Dynamic Rules saved!');
              }}
              className="rounded-xl bg-[#064E3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#053E2F]"
            >
              {updatePolicy.isPending ? 'Saving...' : 'Save Commercial Policy'}
            </button>
          </div>
        </div>
      )}

      {tab === 'customer-plans' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5 text-xs shadow-card">
            <h2 className="text-sm font-extrabold text-[#0F172A]">Create Customer Plan</h2>
            <input
              placeholder="Plan Name (e.g. Smart Monthly)"
              className="w-full rounded-xl px-3 py-2"
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
            />
            <input
              placeholder="Code (e.g. SMART_30)"
              className="w-full rounded-xl px-3 py-2"
              value={custForm.code}
              onChange={(e) => setCustForm({ ...custForm, code: e.target.value })}
            />
            <select
              className="w-full rounded-xl px-3 py-2"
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
                placeholder="Price (₹)"
                className="rounded-xl px-3 py-2"
                value={custForm.priceInr}
                onChange={(e) => setCustForm({ ...custForm, priceInr: e.target.value })}
              />
              <input
                type="number"
                placeholder="Discount %"
                className="rounded-xl px-3 py-2"
                value={custForm.deliveryDiscountPercent}
                onChange={(e) =>
                  setCustForm({ ...custForm, deliveryDiscountPercent: e.target.value })
                }
              />
            </div>
            <select
              className="w-full rounded-xl px-3 py-2"
              value={custForm.targetPlatform}
              onChange={(e) => setCustForm({ ...custForm, targetPlatform: e.target.value })}
            >
              <option value="BOTH">Show on App &amp; Website</option>
              <option value="CUSTOMER_APP">Customer App Only</option>
              <option value="CUSTOMER_WEB">Customer Website Only</option>
            </select>
            <button
              type="button"
              disabled={createCustPlan.isPending}
              onClick={() =>
                createCustPlan.mutate({
                  name: custForm.name,
                  code: custForm.code,
                  tier: custForm.tier,
                  priceMinor: Math.round(Number(custForm.priceInr || 0) * 100),
                  durationDays: Number(custForm.durationDays) || 30,
                  deliveryDiscountPercent: Number(custForm.deliveryDiscountPercent || 0),
                  allowRecurringSchedules: custForm.allowRecurringSchedules,
                  benefits: [`${custForm.deliveryDiscountPercent || 0}% delivery discount`],
                })
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#064E3B] py-2.5 font-bold text-white hover:bg-[#053E2F]"
            >
              <Plus className="h-3.5 w-3.5" /> Create Customer Plan
            </button>
          </div>

          <div className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-2">
            {configToast && (
              <div className="mb-3 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-3 py-2 text-xs font-semibold text-[#064E3B]">
                {configToast}
              </div>
            )}
            <h2 className="mb-4 text-sm font-extrabold text-[#0F172A]">
              Customer Plans ({customerPlans.length})
            </h2>
            <div className="space-y-2.5">
              {customerPlans.map((p) => (
                <div
                  key={String(p.id)}
                  className="flex items-center justify-between rounded-xl border border-[#EEF3F0] bg-[#F8FBFA] p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      {String(p.name)}{' '}
                      <span className="ml-1 rounded-full bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                        {String(p.tier)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      ₹{(Number(p.priceMinor) / 100).toLocaleString('en-IN')} /{' '}
                      {String(p.durationDays)}d • {String(p.deliveryDiscountPercent)}% off
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        toggleCustPlan.mutate({ id: String(p.id), isActive: !p.isActive })
                      }
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        p.isActive
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" /> {p.isActive ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCustPlan.mutate(String(p.id))}
                      className="rounded-xl bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                      title="Delete Plan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'supplier-plans' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5 text-xs shadow-card">
            <h2 className="text-sm font-extrabold text-[#0F172A]">Create Supplier Plan</h2>
            <input
              placeholder="Plan Name (e.g. Growth Partner)"
              className="w-full rounded-xl px-3 py-2"
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
            />
            <input
              placeholder="Code (e.g. GROWTH_M)"
              className="w-full rounded-xl px-3 py-2"
              value={supForm.code}
              onChange={(e) => setSupForm({ ...supForm, code: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Price (₹)"
                className="rounded-xl px-3 py-2"
                value={supForm.priceInr}
                onChange={(e) => setSupForm({ ...supForm, priceInr: e.target.value })}
              />
              <input
                type="number"
                placeholder="Commission %"
                className="rounded-xl px-3 py-2"
                value={supForm.commissionPercent}
                onChange={(e) => setSupForm({ ...supForm, commissionPercent: e.target.value })}
              />
            </div>
            <button
              type="button"
              disabled={createSupPlan.isPending}
              onClick={() =>
                createSupPlan.mutate({
                  name: supForm.name,
                  code: supForm.code,
                  priceMinor: Math.round(Number(supForm.priceInr || 0) * 100),
                  duration: supForm.duration,
                  durationDays: Number(supForm.durationDays) || 30,
                  commissionPercent: Number(supForm.commissionPercent || 0),
                  zeroCommissionQuota: Number(supForm.zeroCommissionQuota || 0),
                  priorityBoost: Number(supForm.priorityBoost) || 1,
                  benefits: [`${supForm.zeroCommissionQuota || 0} zero-commission bookings`],
                })
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#064E3B] py-2.5 font-bold text-white hover:bg-[#053E2F]"
            >
              <Plus className="h-3.5 w-3.5" /> Create Supplier Plan
            </button>
          </div>

          <div className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-2">
            <h2 className="mb-4 text-sm font-extrabold text-[#0F172A]">
              Supplier Plans ({supplierPlans.length})
            </h2>
            <div className="space-y-2.5">
              {supplierPlans.map((p) => (
                <div
                  key={String(p.id)}
                  className="flex items-center justify-between rounded-xl border border-[#EEF3F0] bg-[#F8FBFA] p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">
                      {String(p.name)}{' '}
                      <span className="ml-1 font-mono text-[11px] font-bold text-[#059669]">
                        ({String(p.code)})
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      ₹{(Number(p.priceMinor) / 100).toLocaleString('en-IN')} •{' '}
                      {String(p.commissionPercent)}% comm. • {String(p.zeroCommissionQuota)} free
                      quota
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        toggleSupPlan.mutate({ id: String(p.id), isActive: !p.isActive })
                      }
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        p.isActive
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" /> {p.isActive ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSupPlan.mutate(String(p.id))}
                      className="rounded-xl bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
                      title="Delete Plan"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'recurring-jobs' && (
        <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
          <div className="border-b border-[#EEF3F0] px-5 py-4">
            <h2 className="text-sm font-extrabold text-[#0F172A]">
              Recurring Schedule Worker Jobs ({recurringJobs.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Frequency</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Next Run</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Generated</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Retries</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {recurringJobs.map((j) => (
                  <tr key={String(j.id)} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3 font-bold text-[#0F172A]">{String(j.frequency)}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {j.nextRunAt ? new Date(String(j.nextRunAt)).toLocaleString() : '—'}
                    </td>
                    <td className="px-4 py-3">{String(j.deliveriesGenerated ?? 0)}</td>
                    <td className="px-4 py-3">{String(j.retryCount ?? 0)}</td>
                    <td className="px-4 py-3">
                      <StatusPill label={String(j.status)} tone="green" />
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
