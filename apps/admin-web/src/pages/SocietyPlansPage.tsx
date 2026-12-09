import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { TANKER_CAPACITIES } from '@tankerseva/shared-constants';
import {
  formatCurrencyMinor,
  type SocietyPlanRequestDTO,
  type SocietyProgramConfigDTO,
  type SocietyProgramPackageDTO,
} from '@tankerseva/shared-types';
import { adminApi } from '../services/api';

const STATUS_BADGE: Record<SocietyPlanRequestDTO['status'], string> = {
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800 border-amber-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
};

type AdminSocietyTab = 'REQUESTS' | 'PACKAGES' | 'PROGRAM_SETTINGS';

export function SocietyPlansPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminSocietyTab>('REQUESTS');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [reviewing, setReviewing] = useState<{
    plan: SocietyPlanRequestDTO;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  // Program Config Editable State (synced live to DB -> App & Website)
  const [programDraft, setProgramDraft] = useState<SocietyProgramConfigDTO | null>(null);
  const [timeWindowsText, setTimeWindowsText] = useState('');
  const [programSavedMsg, setProgramSavedMsg] = useState('');

  // Package Creation Draft
  const [newPkgName, setNewPkgName] = useState('');
  const [newPkgCode, setNewPkgCode] = useState('');
  const [newPkgBadge, setNewPkgBadge] = useState('PRIORITY');
  const [newPkgRecommendedFor, setNewPkgRecommendedFor] = useState('');
  const [newPkgCapacity, setNewPkgCapacity] = useState<number>(10000);
  const [newPkgFreq, setNewPkgFreq] = useState<number>(3);
  const [newPkgTankers, setNewPkgTankers] = useState<number>(2);
  const [newPkgDiscount, setNewPkgDiscount] = useState<number>(10);
  const [newPkgDesc, setNewPkgDesc] = useState('');
  const [newPkgHighlights, setNewPkgHighlights] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-society-plans', statusFilter],
    queryFn: () => adminApi.admin.listSocietyPlans(statusFilter || undefined),
  });

  const { data: programRes, isLoading: loadingProgram } = useQuery({
    queryKey: ['admin-society-program'],
    queryFn: () => adminApi.admin.getSocietyProgram(),
  });

  useEffect(() => {
    if (programRes?.data) {
      setProgramDraft(programRes.data);
      setTimeWindowsText((programRes.data.timeWindows ?? []).join('\n'));
    }
  }, [programRes?.data]);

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

  const saveProgramMutation = useMutation({
    mutationFn: (payload: Partial<SocietyProgramConfigDTO>) =>
      adminApi.admin.updateSocietyProgram(payload),
    onSuccess: (res) => {
      setProgramDraft(res.data);
      setTimeWindowsText((res.data.timeWindows ?? []).join('\n'));
      setProgramSavedMsg('Society program rules, packages & explanations saved live to MongoDB.');
      void queryClient.invalidateQueries({ queryKey: ['admin-society-program'] });
    },
  });

  const pendingCount = plans.filter((p) => p.status === 'PENDING_APPROVAL').length;
  const approvedCount = plans.filter((p) => p.status === 'APPROVED').length;
  const monthlyTankersCommitted = plans
    .filter((p) => p.status === 'APPROVED')
    .reduce((sum, p) => sum + p.monthlyTrips, 0);

  const handleSaveProgram = () => {
    if (!programDraft) return;
    setProgramSavedMsg('');
    saveProgramMutation.mutate({
      heroBadge: programDraft.heroBadge,
      heroTitle: programDraft.heroTitle,
      heroSubtitle: programDraft.heroSubtitle,
      approvalPolicyTitle: programDraft.approvalPolicyTitle,
      approvalPolicyDescription: programDraft.approvalPolicyDescription,
      societyDiscountPercent: Number(programDraft.societyDiscountPercent) || 0,
      allowedCapacitiesLiters: programDraft.allowedCapacitiesLiters,
      deliveriesPerWeekOptions: programDraft.deliveriesPerWeekOptions,
      tankersPerDeliveryOptions: programDraft.tankersPerDeliveryOptions,
      timeWindows: timeWindowsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      features: programDraft.features,
      workflowSteps: programDraft.workflowSteps,
      packages: programDraft.packages,
    });
  };

  const handleAddPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!programDraft || !newPkgName.trim()) return;
    const nextPkg: SocietyProgramPackageDTO = {
      id: `pkg-${Date.now()}`,
      code: (newPkgCode.trim() || newPkgName.trim().slice(0, 16)).toUpperCase().replace(/\s+/g, '_'),
      name: newPkgName.trim(),
      badge: newPkgBadge.trim() || undefined,
      recommendedFor: newPkgRecommendedFor.trim() || 'Residential Societies',
      capacityLiters: newPkgCapacity,
      deliveriesPerWeek: newPkgFreq,
      tankersPerDelivery: newPkgTankers,
      discountPercent: newPkgDiscount,
      description: newPkgDesc.trim() || 'Priority scheduled water supply package.',
      highlights: newPkgHighlights
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      isActive: true,
    };
    const nextPackages = [...(programDraft.packages ?? []), nextPkg];
    setProgramDraft({ ...programDraft, packages: nextPackages });
    saveProgramMutation.mutate({ packages: nextPackages });
    setNewPkgName('');
    setNewPkgCode('');
    setNewPkgRecommendedFor('');
    setNewPkgDesc('');
    setNewPkgHighlights('');
  };

  const togglePackageActive = (pkgId: string) => {
    if (!programDraft) return;
    const nextPackages = programDraft.packages.map((p) =>
      p.id === pkgId ? { ...p, isActive: !p.isActive } : p
    );
    setProgramDraft({ ...programDraft, packages: nextPackages });
    saveProgramMutation.mutate({ packages: nextPackages });
  };

  const removePackage = (pkgId: string) => {
    if (!programDraft) return;
    const nextPackages = programDraft.packages.filter((p) => p.id !== pkgId);
    setProgramDraft({ ...programDraft, packages: nextPackages });
    saveProgramMutation.mutate({ packages: nextPackages });
  };

  return (
    <div className="space-y-6">
      {/* Header + Detailed Governance Explanation */}
      <div className="rounded-2xl border border-[#D9E8EF] bg-[#F2FAFD] p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#123456]">
              Society &amp; Apartment Bulk Plans Control Center
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage every aspect of Society / Apartment water supply dynamically: Admin-only
              approval workflow, society bulk packages, contract discount %, allowed capacities
              (3,000 L / 6,000 L / 10,000 L), and step-by-step explanations shown live on Customer
              App &amp; Website.
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-[#0878C9]/20 bg-white p-3.5 text-xs text-slate-700 leading-relaxed">
          <strong className="text-[#0878C9]">How Society Allocation Works (Detailed Policy):</strong>{' '}
          Unlike normal instant bookings, society bulk plan requests are held in{' '}
          <strong>PENDING ADMIN APPROVAL</strong> and NEVER broadcast openly to drivers. Admin
          verifies the housing society registration/GSTIN, total flats, gate access instructions, and
          authorised signatory before approving priority summer slots and monthly GST billing.
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          {
            key: 'REQUESTS' as const,
            label: `Approval Requests (${plans.length})`,
            icon: ShieldCheck,
          },
          {
            key: 'PACKAGES' as const,
            label: `Society Plan Packages (${programDraft?.packages?.length ?? 0})`,
            icon: FileSpreadsheet,
          },
          {
            key: 'PROGRAM_SETTINGS' as const,
            label: 'Content, Estimator Rules & Explanations',
            icon: Sparkles,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-[#0878C9] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {programSavedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {programSavedMsg}
        </div>
      )}

      {/* TAB 1: APPROVAL REQUESTS QUEUE */}
      {activeTab === 'REQUESTS' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid flex-1 gap-4 sm:grid-cols-3">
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

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
            >
              <option value="">All Requests ({plans.length})</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved Priority Plans</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading society plan requests...
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No society plan requests submitted yet.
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
        </div>
      )}

      {/* TAB 2: DYNAMIC SOCIETY PACKAGES */}
      {activeTab === 'PACKAGES' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddPackage}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#0878C9]" />
              <h2 className="text-base font-bold text-[#123456]">
                Add Society Plan Package (Live on App &amp; Website)
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                required
                placeholder="Package Name (e.g. High-Rise Priority)"
                value={newPkgName}
                onChange={(e) => setNewPkgName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Code (e.g. SOCIETY_PRIORITY)"
                value={newPkgCode}
                onChange={(e) => setNewPkgCode(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
              <input
                placeholder="Badge (e.g. MOST POPULAR)"
                value={newPkgBadge}
                onChange={(e) => setNewPkgBadge(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Recommended For (e.g. 50-200 Flats)"
                value={newPkgRecommendedFor}
                onChange={(e) => setNewPkgRecommendedFor(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newPkgCapacity}
                onChange={(e) => setNewPkgCapacity(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {TANKER_CAPACITIES.map((c) => (
                  <option key={c.liters} value={c.liters}>
                    {c.liters.toLocaleString('en-IN')} L ({c.liters / 1000} KL)
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={7}
                placeholder="Deliveries / Week"
                value={newPkgFreq}
                onChange={(e) => setNewPkgFreq(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                max={10}
                placeholder="Tankers / Slot"
                value={newPkgTankers}
                onChange={(e) => setNewPkgTankers(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                max={50}
                placeholder="Contract Discount %"
                value={newPkgDiscount}
                onChange={(e) => setNewPkgDiscount(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Detailed Explanation / Description"
                value={newPkgDesc}
                onChange={(e) => setNewPkgDesc(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Highlights (comma separated)"
                value={newPkgHighlights}
                onChange={(e) => setNewPkgHighlights(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saveProgramMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" /> Add Society Plan Package
            </button>
          </form>

          {loadingProgram || !programDraft ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Loading packages...
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {programDraft.packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#D8F5F0] px-2.5 py-0.5 text-[11px] font-bold text-[#009F9A]">
                        {pkg.badge || pkg.code}
                      </span>
                      <span className="text-xs font-bold text-[#0878C9]">
                        {pkg.discountPercent}% OFF
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-bold text-[#123456]">{pkg.name}</h3>
                    <p className="text-xs font-medium text-slate-500">{pkg.recommendedFor}</p>
                    <p className="mt-2 text-xs text-slate-600">{pkg.description}</p>
                    <div className="mt-3 rounded-xl bg-[#F2FAFD] p-3 text-xs text-[#123456] space-y-1">
                      <div>Tanker: <strong>{pkg.capacityLiters.toLocaleString('en-IN')} L</strong></div>
                      <div>Schedule: <strong>{pkg.deliveriesPerWeek}x / week · {pkg.tankersPerDelivery} tanker(s)</strong></div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => togglePackageActive(pkg.id)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold ${
                        pkg.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {pkg.isActive ? 'Active' : 'Hidden'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removePackage(pkg.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SOCIETY PROGRAM CONTENT, ESTIMATOR RULES & EXPLANATIONS */}
      {activeTab === 'PROGRAM_SETTINGS' && programDraft && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Hero Badge</label>
              <input
                value={programDraft.heroBadge}
                onChange={(e) => setProgramDraft({ ...programDraft, heroBadge: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Default Society Contract Discount (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={programDraft.societyDiscountPercent}
                onChange={(e) =>
                  setProgramDraft({
                    ...programDraft,
                    societyDiscountPercent: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Hero Title</label>
              <input
                value={programDraft.heroTitle}
                onChange={(e) => setProgramDraft({ ...programDraft, heroTitle: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Hero Subtitle</label>
              <textarea
                rows={2}
                value={programDraft.heroSubtitle}
                onChange={(e) => setProgramDraft({ ...programDraft, heroSubtitle: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Approval Workflow Policy Heading
              </label>
              <input
                value={programDraft.approvalPolicyTitle}
                onChange={(e) =>
                  setProgramDraft({ ...programDraft, approvalPolicyTitle: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Preferred Delivery Time Windows (one per line)
              </label>
              <textarea
                rows={4}
                value={timeWindowsText}
                onChange={(e) => setTimeWindowsText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Detailed Approval &amp; Priority Supply Explanation
              </label>
              <textarea
                rows={3}
                value={programDraft.approvalPolicyDescription}
                onChange={(e) =>
                  setProgramDraft({ ...programDraft, approvalPolicyDescription: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Workflow Steps Editor */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <h3 className="text-sm font-bold text-[#123456]">
              Step-by-Step Society Workflow Explanations
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              {programDraft.workflowSteps.map((step, idx) => (
                <div key={step.stepNumber} className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <div className="text-xs font-bold text-[#0878C9]">Step {step.stepNumber}</div>
                  <input
                    value={step.title}
                    onChange={(e) => {
                      const next = [...programDraft.workflowSteps];
                      next[idx] = { ...step, title: e.target.value };
                      setProgramDraft({ ...programDraft, workflowSteps: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                  />
                  <textarea
                    rows={3}
                    value={step.description}
                    onChange={(e) => {
                      const next = [...programDraft.workflowSteps];
                      next[idx] = { ...step, description: e.target.value };
                      setProgramDraft({ ...programDraft, workflowSteps: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Features Cards Editor */}
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <h3 className="text-sm font-bold text-[#123456]">
              Society Benefits Cards (App &amp; Website)
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              {programDraft.features.map((feat, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <input
                    value={feat.title}
                    onChange={(e) => {
                      const next = [...programDraft.features];
                      next[idx] = { ...feat, title: e.target.value };
                      setProgramDraft({ ...programDraft, features: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold"
                  />
                  <textarea
                    rows={2}
                    value={feat.desc}
                    onChange={(e) => {
                      const next = [...programDraft.features];
                      next[idx] = { ...feat, desc: e.target.value };
                      setProgramDraft({ ...programDraft, features: next });
                    }}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saveProgramMutation.isPending}
            onClick={handleSaveProgram}
            className="rounded-xl bg-brand-primary px-6 py-2.5 text-sm font-semibold text-white"
          >
            {saveProgramMutation.isPending
              ? 'Saving...'
              : 'Save Society Content & Policy to Database'}
          </button>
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
