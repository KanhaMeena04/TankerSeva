import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CalendarClock, CheckCircle2, Crown, FileText } from 'lucide-react';
import { httpClient as webApi } from '../services/api';

export function CustomerSubscriptionsPage() {
  const queryClient = useQueryClient();
  const { data: plans = [] } = useQuery({
    queryKey: ['customer-plans'],
    queryFn: async () => (await webApi.get<Record<string, unknown>[]>('/subscriptions/customer-plans')).data,
  });
  const { data: mySub } = useQuery({
    queryKey: ['customer-sub-me'],
    queryFn: async () => (await webApi.get<Record<string, unknown> | null>('/subscriptions/customer-me')).data,
  });
  const { data: schedules = [] } = useQuery({
    queryKey: ['customer-recurring'],
    queryFn: async () => (await webApi.get<Record<string, unknown>[]>('/subscriptions/recurring')).data,
  });

  const subscribeMutation = useMutation({
    mutationFn: async (plan: { id: string; priceMinor: number }) => {
      if (plan.priceMinor <= 0) {
        return webApi.post('/subscriptions/customer-subscribe', { planId: plan.id, autoRenew: true });
      }
      const orderRes = await webApi.post<{
        orderId: string;
        paymentSessionId: string;
        cashfreeEnv: string;
      }>('/subscriptions/customer-create-payment-order', { planId: plan.id, autoRenew: true });
      const { orderId, paymentSessionId, cashfreeEnv } = orderRes.data;

      await new Promise<void>((resolve, reject) => {
        const g = window as unknown as {
          Cashfree?: (opts: { mode: string }) => {
            checkout: (opts: { paymentSessionId: string; redirectTarget: string }) => Promise<{ error?: { message?: string } }>;
          };
        };
        const launch = async () => {
          try {
            const cf = g.Cashfree?.({ mode: cashfreeEnv || 'production' });
            if (!cf) return reject(new Error('Cashfree SDK unavailable'));
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
            const res = await cf.checkout({
              paymentSessionId,
              redirectTarget: isLocal ? '_blank' : '_modal',
            });
            if (res?.error) return reject(new Error(res.error.message || 'Payment cancelled'));
            resolve();
          } catch (e) {
            reject(e);
          }
        };
        if (g.Cashfree) {
          void launch();
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
        script.onload = () => void launch();
        script.onerror = () => reject(new Error('Failed to load Cashfree SDK'));
        document.body.appendChild(script);
      });

      return webApi.post('/subscriptions/customer-verify-payment', {
        orderId,
        planId: plan.id,
        autoRenew: true,
      });
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['customer-sub-me'] }),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div>
        <h1 className="text-3xl font-bold text-[#0F2752]">Water Subscription Plans</h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Save on delivery charges, unlock priority dispatch, and automate recurring tanker deliveries.
        </p>
      </div>

      {mySub && (
        <div className="flex items-center justify-between rounded-2xl border border-[#0F2752]/30 bg-[#EFE0B8] p-5">
          <div className="flex items-center gap-3">
            <Crown className="h-6 w-6 text-[#0F2752]" />
            <div>
              <p className="font-bold text-[#0F2752]">Active Plan: {String(mySub.planSnapshotName)}</p>
              <p className="text-xs text-[#64748B]">
                Delivery Discount: {String(mySub.deliveryDiscountPercent)}% • Expires:{' '}
                {new Date(String(mySub.expiresAt)).toLocaleDateString()}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[#0F2752] px-3 py-1 text-xs font-bold text-white">ACTIVE</span>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {plans.map((p) => (
          <div key={String(p.id)} className="flex flex-col justify-between rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
            <div>
              <span className="rounded-full bg-[#F6E9C8] px-3 py-1 text-xs font-bold text-[#0F2752]">
                {String(p.tier)}
              </span>
              <h2 className="mt-3 text-xl font-bold text-[#0F2752]">{String(p.name)}</h2>
              <p className="mt-1 text-2xl font-extrabold text-[#0F2752]">
                {Number(p.priceMinor) === 0 ? 'Free' : `₹${(Number(p.priceMinor) / 100).toLocaleString('en-IN')}`}
                <span className="text-xs font-normal text-[#64748B]"> / {String(p.durationDays)} days</span>
              </p>
              <ul className="mt-4 space-y-2 text-sm text-[#64748B]">
                {((p.benefits as string[]) ?? []).map((b, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#0F2752]" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              disabled={subscribeMutation.isPending}
              onClick={() => subscribeMutation.mutate({ id: String(p.id), priceMinor: Number(p.priceMinor || 0) })}
              className="mt-6 w-full rounded-xl bg-[#0F2752] py-2.5 text-sm font-bold text-white hover:opacity-90"
            >
              Choose {String(p.name)}
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-[#0F2752]" />
          <h2 className="text-lg font-bold text-[#0F2752]">My Recurring Schedules ({schedules.length})</h2>
        </div>
        {schedules.length === 0 ? (
          <p className="text-sm text-[#64748B]">No recurring schedules configured yet.</p>
        ) : (
          <div className="space-y-3">
            {schedules.map((s) => (
              <div key={String(s.id)} className="flex items-center justify-between rounded-xl border border-[#E5D2A4] p-4">
                <div>
                  <p className="font-semibold text-[#0F2752]">
                    {String(s.capacityLiters)} L ({String(s.variant)}) • {String(s.frequency)}
                  </p>
                  <p className="text-xs text-[#64748B]">Slot: {String(s.preferredTimeSlot)}</p>
                </div>
                <span className="rounded-full bg-[#EFE0B8] px-3 py-1 text-xs font-semibold text-[#0F2752]">
                  {String(s.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function BusinessWaterPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    businessName: '',
    businessCategory: 'HOUSING_SOCIETY',
    orderType: 'MONTHLY_CONTRACT',
    contactPerson: '',
    mobile: '',
    primaryLocation: '',
    waterCategory: 'POTABLE',
    dailyWaterLiters: '20000',
    monthlyWaterLiters: '600000',
    requiredTankerCapacity: '10000',
    dailyTankerCount: '2',
    preferredDeliveryTime: '06:00 AM - 09:00 AM',
    supplyFrequency: 'DAILY',
    contractDurationMonths: '6',
  });

  const { data: enquiries = [] } = useQuery({
    queryKey: ['my-b2b-enquiries'],
    queryFn: async () => (await webApi.get<Record<string, unknown>[]>('/b2b/enquiries/me')).data,
  });

  const { data: quotations = [] } = useQuery({
    queryKey: ['my-b2b-quotations'],
    queryFn: async () => (await webApi.get<Record<string, unknown>[]>('/b2b/quotations/me')).data,
  });

  const { data: contracts = [] } = useQuery({
    queryKey: ['my-b2b-contracts'],
    queryFn: async () => (await webApi.get<Record<string, unknown>[]>('/b2b/contracts/me')).data,
  });

  const submitEnquiry = useMutation({
    mutationFn: (payload: Record<string, unknown>) => webApi.post('/b2b/enquiries', payload),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my-b2b-enquiries'] }),
  });

  const respondQuote = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'ACCEPT' | 'REJECT' }) =>
      webApi.post(`/b2b/quotations/${id}/respond`, { action }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-b2b-quotations'] });
      void queryClient.invalidateQueries({ queryKey: ['my-b2b-contracts'] });
    },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <div className="rounded-3xl bg-gradient-to-r from-[#0F2752] to-[#0F2752] p-8 text-white">
        <div className="flex items-center gap-3">
          <Building2 className="h-8 w-8" />
          <h1 className="text-3xl font-bold">Business & Enterprise Water Supply</h1>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-white/90">
          Dedicated bulk tanker contracts for hospitals, hotels, housing societies, construction sites, and factories.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-[#0F2752]">Submit B2B Water Enquiry</h2>
          <div className="space-y-3 text-sm">
            <input
              placeholder="Business / Society Name"
              className="w-full rounded-xl border border-[#E5D2A4] px-3 py-2"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Contact Person"
                className="rounded-xl border border-[#E5D2A4] px-3 py-2"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              />
              <input
                placeholder="Mobile (+91...)"
                className="rounded-xl border border-[#E5D2A4] px-3 py-2"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              />
            </div>
            <input
              placeholder="Primary Delivery Location"
              className="w-full rounded-xl border border-[#E5D2A4] px-3 py-2"
              value={form.primaryLocation}
              onChange={(e) => setForm({ ...form, primaryLocation: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                className="rounded-xl border border-[#E5D2A4] px-3 py-2"
                value={form.waterCategory}
                onChange={(e) => setForm({ ...form, waterCategory: e.target.value })}
              >
                <option value="POTABLE">Potable / Drinking Water</option>
                <option value="GENERAL_UTILITY">General Utility Water</option>
                <option value="CONSTRUCTION">Construction Water</option>
                <option value="INDUSTRIAL">Industrial Water</option>
              </select>
              <input
                type="number"
                placeholder="Daily Tankers"
                className="rounded-xl border border-[#E5D2A4] px-3 py-2"
                value={form.dailyTankerCount}
                onChange={(e) => setForm({ ...form, dailyTankerCount: e.target.value })}
              />
            </div>
            <button
              disabled={submitEnquiry.isPending}
              onClick={() =>
                submitEnquiry.mutate({
                  ...form,
                  dailyWaterLiters: Number(form.dailyWaterLiters),
                  monthlyWaterLiters: Number(form.monthlyWaterLiters),
                  requiredTankerCapacity: Number(form.requiredTankerCapacity),
                  dailyTankerCount: Number(form.dailyTankerCount),
                  contractDurationMonths: Number(form.contractDurationMonths),
                })
              }
              className="w-full rounded-xl bg-[#0F2752] py-2.5 font-bold text-white hover:opacity-90"
            >
              {submitEnquiry.isPending ? 'Submitting...' : 'Request Custom Quotation'}
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-[#0F2752]">
              <FileText className="h-5 w-5 text-[#0F2752]" /> Quotations ({quotations.length})
            </h2>
            {quotations.length === 0 ? (
              <p className="text-sm text-[#64748B]">No quotations received yet ({enquiries.length} enquiries submitted).</p>
            ) : (
              <div className="space-y-3">
                {quotations.map((q) => (
                  <div key={String(q.id)} className="rounded-xl border border-[#E5D2A4] p-4 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#0F2752]">{String(q.quotationCode)}</span>
                      <span className="rounded-full bg-[#EFE0B8] px-2.5 py-0.5 text-xs font-semibold text-[#0F2752]">
                        {String(q.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#0F2752]">
                      Monthly Est: ₹{(Number(q.monthlyEstimateMinor) / 100).toLocaleString('en-IN')}
                    </p>
                    {q.status === 'SENT' && (
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => respondQuote.mutate({ id: String(q.id), action: 'ACCEPT' })}
                          className="rounded-lg bg-[#0F2752] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Accept & Activate Contract
                        </button>
                        <button
                          onClick={() => respondQuote.mutate({ id: String(q.id), action: 'REJECT' })}
                          className="rounded-lg border border-[#E5D2A4] px-3 py-1.5 text-xs font-semibold text-[#64748B]"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
            <h2 className="mb-3 text-lg font-bold text-[#0F2752]">Active Contracts ({contracts.length})</h2>
            {contracts.length === 0 ? (
              <p className="text-sm text-[#64748B]">No active B2B contracts yet.</p>
            ) : (
              <div className="space-y-2 text-sm">
                {contracts.map((c) => (
                  <div key={String(c.id)} className="flex items-center justify-between rounded-xl border border-[#E5D2A4] p-3">
                    <div>
                      <p className="font-semibold text-[#0F2752]">{String(c.contractNumber)}</p>
                      <p className="text-xs text-[#64748B]">
                        {String(c.dailyTankerCount)}x {String(c.tankerCapacityLiters)}L • {String(c.waterCategory)}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#EFE0B8] px-2.5 py-0.5 text-xs font-semibold text-[#0F2752]">
                      {String(c.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
