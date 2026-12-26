import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  Info,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { TANKER_CAPACITIES } from '@tankerseva/shared-constants';
import {
  formatCurrencyMinor,
  type SocietyPlanRequestDTO,
  type SocietyProgramConfigDTO,
  type SocietyProgramPackageDTO,
} from '@tankerseva/shared-types';
import { HeroBanner, PageHeader, StatCard, StatusPill, type PillTone } from '../components/AdminUi';
import { adminApi } from '../services/api';

function societyStatusTone(status: SocietyPlanRequestDTO['status']): PillTone {
  if (status === 'APPROVED') return 'green';
  if (status === 'PENDING_APPROVAL') return 'amber';
  return 'rose';
}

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

  const [programDraft, setProgramDraft] = useState<SocietyProgramConfigDTO | null>(null);
  const [timeWindowsText, setTimeWindowsText] = useState('');
  const [programSavedMsg, setProgramSavedMsg] = useState('');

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
      code: (newPkgCode.trim() || newPkgName.trim().slice(0, 16))
        .toUpperCase()
        .replace(/\s+/g, '_'),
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
    <div className="space-y-5">
      <PageHeader
        title="Society Plans"
        subtitle="Manage Society / Apartment bulk water supply, approvals, packages and policy."
        icon={Building2}
        breadcrumb="Society Plans"
      />

      <HeroBanner
        title="Society & Apartment Bulk Plans Control Center"
        subtitle="Manage every aspect of Society / Apartment water supply dynamically: Admin-only approval workflow, society bulk packages, contract discount %, allowed capacities (3,000 L / 6,000 L / 10,000 L), and step-by-step explanations shown live on Customer App & Website."
        icon={Building2}
        variant="society"
      >
        <div className="mt-2 flex items-start gap-2.5 rounded-xl border border-[#CBEAD9] bg-white/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
          <div>
            <strong className="text-[#0F172A]">
              How Society Allocation Works (Detailed Policy):
            </strong>{' '}
            Unlike normal instant bookings, society bulk plan requests are held in{' '}
            <strong>PENDING ADMIN APPROVAL</strong> and NEVER broadcast openly to drivers. Admin
            verifies the housing society registration/GSTIN, total flats, gate access instructions,
            and authorised signatory before approving priority summer slots and monthly GST billing.
          </div>
        </div>
      </HeroBanner>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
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
                  ? 'bg-[#064E3B] text-white shadow-sm'
                  : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {programSavedMsg && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-3 text-xs font-semibold text-[#065F46]">
          {programSavedMsg}
        </div>
      )}

      {/* TAB 1: APPROVAL REQUESTS QUEUE */}
      {activeTab === 'REQUESTS' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid flex-1 gap-4 sm:grid-cols-3">
              <StatCard
                label="Pending Admin Approval"
                value={pendingCount}
                tone="amber"
                icon={Clock3}
              />
              <StatCard
                label="Approved Priority Societies"
                value={approvedCount}
                tone="green"
                icon={ShieldCheck}
              />
              <StatCard
                label="Approved Monthly Tankers"
                value={`${monthlyTankersCommitted} trips/mo`}
                tone="blue"
                icon={Truck}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-[#DCE6E2] bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700"
            >
              <option value="">All Requests ({plans.length})</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved Priority Plans</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          {isLoading ? (
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-sm text-slate-400">
              Loading society plan requests...
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-8 text-center text-sm text-slate-400">
              No society plan requests submitted yet.
            </div>
          ) : (
            <div className="space-y-4">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF3F0] pb-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#059669]">
                            #{plan.requestCode}
                          </span>
                          <span className="rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[10px] font-bold text-white">
                            Priority Society
                          </span>
                          <StatusPill
                            label={plan.status.replace(/_/g, ' ')}
                            tone={societyStatusTone(plan.status)}
                          />
                        </div>
                        <h2 className="mt-1 text-base font-extrabold text-[#0F172A]">
                          {plan.societyName}
                        </h2>
                        <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3 w-3" />
                          {plan.cityName}
                          {plan.totalFlatsOrUnits ? ` – ${plan.totalFlatsOrUnits} Units/Flats` : ''}
                          {plan.registrationOrGstin ? ` · GSTIN/Reg: ${plan.registrationOrGstin}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] font-medium text-slate-500">
                        Est. Monthly ({plan.monthlyTrips} tankers/mo)
                      </div>
                      <div className="mt-1 inline-block rounded-xl bg-[#E8F6EE] px-3.5 py-1.5 text-lg font-extrabold text-[#064E3B]">
                        {formatCurrencyMinor(plan.estimatedMonthlyMinor)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 md:grid-cols-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <Building2 className="h-3.5 w-3.5 text-[#059669]" />
                        Complete Society Address
                      </div>
                      <p className="text-xs text-slate-700">{plan.fullAddress}</p>
                      {(plan.localityName || plan.pincode) && (
                        <p className="text-[11px] text-slate-500">
                          {[plan.localityName, plan.pincode].filter(Boolean).join(' – ')}
                        </p>
                      )}
                      {plan.gateInstructions && (
                        <p className="text-[11px] font-medium text-amber-700">
                          Gate: {plan.gateInstructions}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <User className="h-3.5 w-3.5 text-[#059669]" />
                        Authorised &amp; Contact Persons
                      </div>
                      <p className="text-xs text-slate-700">
                        Authorised: <strong>{plan.authorisedPersonName}</strong>
                        {plan.authorisedDesignation ? ` (${plan.authorisedDesignation})` : ''}
                      </p>
                      <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Phone className="h-3 w-3" /> {plan.authorisedPersonMobile}
                      </p>
                      <p className="pt-1 text-xs text-slate-700">
                        Site Contact: <strong>{plan.contactPersonName}</strong>
                      </p>
                      <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Phone className="h-3 w-3" /> {plan.contactPersonMobile}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A]">
                        <Calendar className="h-3.5 w-3.5 text-[#059669]" />
                        Requested Schedule Plan
                      </div>
                      <ul className="space-y-0.5 text-xs text-slate-700">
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
                        <p className="text-[11px] text-slate-500">Notes: {plan.notes}</p>
                      )}
                    </div>
                  </div>

                  {plan.adminReviewNotes && (
                    <div className="mt-3 rounded-xl bg-[#F4F8F6] px-3.5 py-2 text-xs text-slate-700">
                      <strong>Admin Review Notes:</strong> {plan.adminReviewNotes}
                    </div>
                  )}

                  {plan.status === 'PENDING_APPROVAL' && (
                    <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#EEF3F0] pt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewing({ plan, decision: 'APPROVED' });
                          setReviewNotes('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewing({ plan, decision: 'REJECTED' });
                          setReviewNotes('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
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
        <div className="space-y-5">
          <form
            onSubmit={handleAddPackage}
            className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
          >
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#059669]" />
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                Add Society Plan Package (Live on App &amp; Website)
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                placeholder="Package Name (e.g. High-Rise Priority)"
                value={newPkgName}
                onChange={(e) => setNewPkgName(e.target.value)}
                className="rounded-xl px-3 py-2 text-xs"
              />
              <input
                placeholder="Code (e.g. SOCIETY_PRIORITY)"
                value={newPkgCode}
                onChange={(e) => setNewPkgCode(e.target.value)}
                className="rounded-xl px-3 py-2 text-xs uppercase"
              />
              <input
                placeholder="Badge (e.g. MOST POPULAR)"
                value={newPkgBadge}
                onChange={(e) => setNewPkgBadge(e.target.value)}
                className="rounded-xl px-3 py-2 text-xs"
              />
              <input
                placeholder="Recommended For (e.g. 50-200 Flats)"
                value={newPkgRecommendedFor}
                onChange={(e) => setNewPkgRecommendedFor(e.target.value)}
                className="rounded-xl px-3 py-2 text-xs"
              />
              <select
                value={newPkgCapacity}
                onChange={(e) => setNewPkgCapacity(Number(e.target.value))}
                className="rounded-xl px-3 py-2 text-xs"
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
                className="rounded-xl px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={1}
                max={10}
                placeholder="Tankers / Slot"
                value={newPkgTankers}
                onChange={(e) => setNewPkgTankers(Number(e.target.value))}
                className="rounded-xl px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={0}
                max={50}
                placeholder="Contract Discount %"
                value={newPkgDiscount}
                onChange={(e) => setNewPkgDiscount(Number(e.target.value))}
                className="rounded-xl px-3 py-2 text-xs"
              />
              <input
                placeholder="Detailed Explanation / Description"
                value={newPkgDesc}
                onChange={(e) => setNewPkgDesc(e.target.value)}
                className="rounded-xl px-3 py-2 text-xs sm:col-span-2"
              />
              <input
                placeholder="Highlights (comma separated)"
                value={newPkgHighlights}
                onChange={(e) => setNewPkgHighlights(e.target.value)}
                className="rounded-xl px-3 py-2 text-xs sm:col-span-2"
              />
            </div>

            <button
              type="submit"
              disabled={saveProgramMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
            >
              <Plus className="h-3.5 w-3.5" /> Add Society Plan Package
            </button>
          </form>

          {loadingProgram || !programDraft ? (
            <div className="rounded-2xl border border-[#E2EAE6] bg-white p-6 text-sm text-slate-400">
              Loading packages...
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {programDraft.packages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                        {pkg.badge || pkg.code}
                      </span>
                      <span className="text-xs font-extrabold text-[#064E3B]">
                        {pkg.discountPercent}% OFF
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-extrabold text-[#0F172A]">{pkg.name}</h3>
                    <p className="text-xs font-medium text-slate-500">{pkg.recommendedFor}</p>
                    <p className="mt-2 text-xs text-slate-600">{pkg.description}</p>
                    <div className="mt-3 space-y-1 rounded-xl bg-[#F4F8F6] p-3 text-xs text-[#0F172A]">
                      <div>
                        Tanker: <strong>{pkg.capacityLiters.toLocaleString('en-IN')} L</strong>
                      </div>
                      <div>
                        Schedule:{' '}
                        <strong>
                          {pkg.deliveriesPerWeek}x / week · {pkg.tankersPerDelivery} tanker(s)
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#EEF3F0] pt-3">
                    <button
                      type="button"
                      onClick={() => togglePackageActive(pkg.id)}
                      className="focus:outline-none"
                    >
                      <StatusPill
                        label={pkg.isActive ? 'Active' : 'Hidden'}
                        tone={pkg.isActive ? 'green' : 'slate'}
                      />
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

      {/* TAB 3: SOCIETY PROGRAM CONTENT */}
      {activeTab === 'PROGRAM_SETTINGS' && programDraft && (
        <div className="space-y-6 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Hero Badge</label>
              <input
                value={programDraft.heroBadge}
                onChange={(e) => setProgramDraft({ ...programDraft, heroBadge: e.target.value })}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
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
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Hero Title</label>
              <input
                value={programDraft.heroTitle}
                onChange={(e) => setProgramDraft({ ...programDraft, heroTitle: e.target.value })}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hero Subtitle
              </label>
              <textarea
                rows={2}
                value={programDraft.heroSubtitle}
                onChange={(e) =>
                  setProgramDraft({ ...programDraft, heroSubtitle: e.target.value })
                }
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Approval Workflow Policy Heading
              </label>
              <input
                value={programDraft.approvalPolicyTitle}
                onChange={(e) =>
                  setProgramDraft({ ...programDraft, approvalPolicyTitle: e.target.value })
                }
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Preferred Delivery Time Windows (one per line)
              </label>
              <textarea
                rows={4}
                value={timeWindowsText}
                onChange={(e) => setTimeWindowsText(e.target.value)}
                className="w-full rounded-xl px-3 py-2 font-mono text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Detailed Approval &amp; Priority Supply Explanation
              </label>
              <textarea
                rows={3}
                value={programDraft.approvalPolicyDescription}
                onChange={(e) =>
                  setProgramDraft({ ...programDraft, approvalPolicyDescription: e.target.value })
                }
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-[#EEF3F0] pt-5">
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Step-by-Step Society Workflow Explanations
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              {programDraft.workflowSteps.map((step, idx) => (
                <div
                  key={step.stepNumber}
                  className="space-y-2 rounded-xl border border-[#E2EAE6] bg-[#F8FBFA] p-3"
                >
                  <div className="text-xs font-bold text-[#059669]">Step {step.stepNumber}</div>
                  <input
                    value={step.title}
                    onChange={(e) => {
                      const next = [...programDraft.workflowSteps];
                      next[idx] = { ...step, title: e.target.value };
                      setProgramDraft({ ...programDraft, workflowSteps: next });
                    }}
                    className="w-full rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  />
                  <textarea
                    rows={3}
                    value={step.description}
                    onChange={(e) => {
                      const next = [...programDraft.workflowSteps];
                      next[idx] = { ...step, description: e.target.value };
                      setProgramDraft({ ...programDraft, workflowSteps: next });
                    }}
                    className="w-full rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-[#EEF3F0] pt-5">
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Society Benefits Cards (App &amp; Website)
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              {programDraft.features.map((feat, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-xl border border-[#E2EAE6] bg-[#F8FBFA] p-3"
                >
                  <input
                    value={feat.title}
                    onChange={(e) => {
                      const next = [...programDraft.features];
                      next[idx] = { ...feat, title: e.target.value };
                      setProgramDraft({ ...programDraft, features: next });
                    }}
                    className="w-full rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  />
                  <textarea
                    rows={2}
                    value={feat.desc}
                    onChange={(e) => {
                      const next = [...programDraft.features];
                      next[idx] = { ...feat, desc: e.target.value };
                      setProgramDraft({ ...programDraft, features: next });
                    }}
                    className="w-full rounded-lg px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saveProgramMutation.isPending}
            onClick={handleSaveProgram}
            className="rounded-xl bg-[#064E3B] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#053E2F]"
          >
            {saveProgramMutation.isPending
              ? 'Saving...'
              : 'Save Society Content & Policy to Database'}
          </button>
        </div>
      )}

      {/* Review Decision Modal */}
      {reviewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#DCE6E2] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#0F172A]">
              {reviewing.decision === 'APPROVED'
                ? 'Approve Priority Society Plan'
                : 'Reject Society Plan Request'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {reviewing.plan.societyName} (#{reviewing.plan.requestCode}) —{' '}
              {reviewing.plan.monthlyTrips} tankers/month
            </p>
            <textarea
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              rows={3}
              placeholder="Add Admin approval / dedicated supplier / GST notes..."
              className="mt-4 w-full rounded-xl p-3 text-xs"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewing(null)}
                className="rounded-xl border border-[#DCE6E2] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                  reviewing.decision === 'APPROVED'
                    ? 'bg-[#064E3B] hover:bg-[#053E2F]'
                    : 'bg-[#DC2626] hover:bg-[#B91C1C]'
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
