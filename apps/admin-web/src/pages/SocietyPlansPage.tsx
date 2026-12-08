import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock3, ShieldCheck, XCircle } from 'lucide-react';
import { formatCurrencyMinor, type SocietyPlanRequestDTO } from '@tankerseva/shared-types';
import { adminApi } from '../services/api';

const STATUS_BADGE: Record<SocietyPlanRequestDTO['status'], string> = {
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800 border-amber-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
};

export function SocietyPlansPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [reviewing, setReviewing] = useState<{
    plan: SocietyPlanRequestDTO;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-society-plans', statusFilter],
    queryFn: () => adminApi.admin.listSocietyPlans(statusFilter || undefined),
  });

  const plans = data?.data ?? [];

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      status,
      adminReviewNotes,
    }: {
      id: string;
      status: 'APPROVED' | 'REJECTED';
      adminReviewNotes?: string;
    }) => adminApi.admin.reviewSocietyPlan(id, { status, adminReviewNotes }),
    onSuccess: () => {
      setReviewing(null);
      setReviewNotes('');
      void queryClient.invalidateQueries({ queryKey: ['admin-society-plans'] });
    },
  });

  const pendingCount = plans.filter((p) => p.status === 'PENDING_APPROVAL').length;
  const approvedCount = plans.filter((p) => p.status === 'APPROVED').length;
  const monthlyTankersCommitted = plans
    .filter((p) => p.status === 'APPROVED')
    .reduce((sum, p) => sum + p.monthlyTrips, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Priority Society Plans &amp; Approvals
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Bulk society requests are held here for Admin verification and never sent directly to
            open supplier broadcast.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800"
        >
          <option value="">All Requests ({plans.length})</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved Priority Plans</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800">
            <Clock3 className="h-4 w-4" /> Pending Admin Approval
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{pendingCount}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-800">
            <ShieldCheck className="h-4 w-4" /> Approved Priority Societies
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{approvedCount}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Approved Monthly Tankers
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#0878C9]">
            {monthlyTankersCommitted} trips/mo
          </div>
        </div>
      </div>

      {/* Requests List */}
      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading society plan requests...
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No society plan requests found.
        </div>
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0878C9]">
                      #{plan.requestCode}
                    </span>
                    <span className="rounded-full bg-[#0878C9] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      PRIORITY SOCIETY
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[plan.status]}`}
                    >
                      {plan.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{plan.societyName}</h2>
                  <p className="text-xs text-slate-500">
                    {plan.cityName}
                    {plan.totalFlatsOrUnits ? ` · ${plan.totalFlatsOrUnits} Units/Flats` : ''}
                    {plan.registrationOrGstin ? ` · GSTIN/Reg: ${plan.registrationOrGstin}` : ''}
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-500">
                    Est. Monthly ({plan.monthlyTrips} tankers/mo)
                  </div>
                  <div className="text-xl font-extrabold text-[#0878C9]">
                    {formatCurrencyMinor(plan.estimatedMonthlyMinor)}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-3">
                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">
                    Complete Society Address
                  </div>
                  <p className="mt-1 text-sm text-slate-800">{plan.fullAddress}</p>
                  {(plan.localityName || plan.pincode) && (
                    <p className="text-xs text-slate-500">
                      {[plan.localityName, plan.pincode].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {plan.gateInstructions && (
                    <p className="mt-1 text-xs text-amber-700">Gate: {plan.gateInstructions}</p>
                  )}
                </div>

                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">
                    Authorised &amp; Contact Persons
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-800">
                    Authorised: {plan.authorisedPersonName}
                    {plan.authorisedDesignation ? ` (${plan.authorisedDesignation})` : ''}
                  </p>
                  <p className="text-xs text-slate-600">{plan.authorisedPersonMobile}</p>
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    Site Contact: {plan.contactPersonName}
                  </p>
                  <p className="text-xs text-slate-600">{plan.contactPersonMobile}</p>
                </div>

                <div>
                  <div className="text-xs font-bold uppercase text-slate-400">
                    Requested Schedule Plan
                  </div>
                  <ul className="mt-1 space-y-0.5 text-sm text-slate-700">
                    <li>
                      Frequency: <strong>{plan.deliveriesPerWeek}x / week</strong>
                    </li>
                    <li>
                      Tanker Size: <strong>{plan.capacityLiters.toLocaleString('en-IN')} L</strong>
                    </li>
                    <li>
                      Per Slot: <strong>{plan.tankersPerDelivery} tanker(s)</strong>
                    </li>
                    <li>
                      Time Window: <strong>{plan.preferredTimeWindow}</strong>
                    </li>
                  </ul>
                  {plan.notes && (
                    <p className="mt-1 text-xs text-slate-500">Notes: {plan.notes}</p>
                  )}
                </div>
              </div>

              {plan.adminReviewNotes && (
                <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-700">
                  <strong>Admin Review Notes:</strong> {plan.adminReviewNotes}
                </div>
              )}

              {plan.status === 'PENDING_APPROVAL' && (
                <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewing({ plan, decision: 'REJECTED' });
                      setReviewNotes('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewing({ plan, decision: 'APPROVED' });
                      setReviewNotes('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0878C9] px-4 py-2 text-xs font-bold text-white hover:bg-[#065FA0]"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve Priority Plan
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Review Decision Modal */}
      {reviewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {reviewing.decision === 'APPROVED'
                ? 'Approve Priority Society Plan'
                : 'Reject Society Plan Request'}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              {reviewing.plan.societyName} (#{reviewing.plan.requestCode}) —{' '}
              {reviewing.plan.monthlyTrips} tankers/month
            </p>
            <textarea
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              rows={3}
              placeholder="Add Admin approval / dedicated supplier / GST notes..."
              className="mt-4 w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewing(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reviewMutation.isPending}
                onClick={() =>
                  reviewMutation.mutate({
                    id: reviewing.plan.id,
                    status: reviewing.decision,
                    adminReviewNotes: reviewNotes.trim() || undefined,
                  })
                }
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white ${
                  reviewing.decision === 'APPROVED' ? 'bg-[#0878C9]' : 'bg-rose-600'
                }`}
              >
                {reviewMutation.isPending ? 'Saving...' : `Confirm ${reviewing.decision}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
