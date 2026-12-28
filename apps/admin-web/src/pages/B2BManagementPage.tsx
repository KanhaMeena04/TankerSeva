import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  ExternalLink,
  FileText,
  IndianRupee,
  Loader2,
  Paperclip,
  Receipt,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { PageHeader, StatCard, StatusPill } from '../components/AdminUi';
import { API_BASE_URL, adminApi as adminSdk, adminHttpClient as adminApi, adminTokenStorage } from '../services/api';

type Tab = 'enquiries' | 'societies' | 'contracts' | 'invoices';

export function B2BManagementPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('enquiries');
  const [assigningSocietyId, setAssigningSocietyId] = useState<string | null>(null);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [viewingContract, setViewingContract] = useState<Record<string, unknown> | null>(null);
  const [search, setSearch] = useState('');
  const [selectedEnquiry, setSelectedEnquiry] = useState<Record<string, unknown> | null>(null);
  const [quoteForm, setQuoteForm] = useState({
    perTankerPriceMinor: '180000',
    deliveryChargeMinor: '0',
    taxPercent: '18',
    monthlyEstimateMinor: '5400000',
    paymentTerms: 'Net 15 days consolidated monthly invoice',
    serviceLevelTerms: 'Guaranteed 2-hour delivery window with backup tanker',
    validUntil: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
  });
  const [agreementPdf, setAgreementPdf] = useState<{
    fileKey: string;
    url: string;
    name: string;
  } | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [quoteSuccessMsg, setQuoteSuccessMsg] = useState<string | null>(null);

  const { data: enquiries = [] } = useQuery({
    queryKey: ['admin-b2b-enquiries'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>[]>('/b2b/admin/enquiries')).data,
  });

  const { data: contracts = [] } = useQuery({
    queryKey: ['admin-b2b-contracts'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>[]>('/b2b/admin/contracts')).data,
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ['admin-b2b-invoices'],
    queryFn: async () => (await adminApi.get<Record<string, unknown>[]>('/b2b/admin/invoices')).data,
  });

  const { data: societyRes } = useQuery({
    queryKey: ['admin-society-plans-b2b'],
    queryFn: () => adminSdk.admin.listSocietyPlans(),
  });
  const societyRequests = societyRes?.data ?? [];

  const reviewSocietyMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      adminSdk.admin.reviewSocietyPlan(id, { status }),
    onSuccess: (_res, vars) => {
      setQuoteSuccessMsg(`Society request ${vars.status.toLowerCase()}!`);
      setTimeout(() => setQuoteSuccessMsg(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-society-plans-b2b'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-society-plans'] });
    },
  });

  const { data: suppliersForAssignRes } = useQuery({
    queryKey: ['admin-suppliers-for-b2b-assign'],
    queryFn: () => adminSdk.admin.listSuppliers({ page: 1, limit: 200 }),
  });
  const allSuppliers = suppliersForAssignRes?.data?.items ?? [];

  const assignSocietySupplierMutation = useMutation({
    mutationFn: ({ societyId, supplierId }: { societyId: string; supplierId: string }) =>
      adminApi.post(`/admin/society-plans/${societyId}/assign-supplier`, { supplierId }),
    onSuccess: () => {
      setAssigningSocietyId(null);
      setSelectedSupplierId('');
      setQuoteSuccessMsg('Supplier assigned! Customer & Supplier both notified.');
      setTimeout(() => setQuoteSuccessMsg(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-society-plans-b2b'] });
    },
  });

  const pushSocietyBidMutation = useMutation({
    mutationFn: (societyId: string) => adminApi.post(`/admin/society-plans/${societyId}/push-to-bid`, {}),
    onSuccess: () => {
      setQuoteSuccessMsg('Contract pushed to Suppliers Bid section!');
      setTimeout(() => setQuoteSuccessMsg(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-society-plans-b2b'] });
    },
  });

  const sendInvoiceMutation = useMutation({
    mutationFn: (invoiceId: string) => adminApi.post(`/b2b/admin/invoices/${invoiceId}/send`, {}),
    onSuccess: () => {
      setQuoteSuccessMsg('Invoice sent to Customer App notifications & dashboard!');
      setTimeout(() => setQuoteSuccessMsg(null), 4000);
    },
  });

  const pushToBidMutation = useMutation({
    mutationFn: (enquiryId: string) =>
      adminApi.post(`/b2b/admin/enquiries/${enquiryId}/push-to-bid`, {
        agreementTitle: 'B2B Quick Bid Agreement',
      }),
    onSuccess: () => {
      setQuoteSuccessMsg('B2B Enquiry pushed to Quick Bid Auction with Agreement!');
      setTimeout(() => setQuoteSuccessMsg(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-b2b-enquiries'] });
    },
  });

  const sendQuoteMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => adminApi.post('/b2b/admin/quotations', payload),
    onSuccess: () => {
      const hadPdf = Boolean(agreementPdf);
      setSelectedEnquiry(null);
      setAgreementPdf(null);
      setUploadError(null);
      setQuoteSuccessMsg(
        hadPdf
          ? 'Quotation & Agreement PDF sent successfully!'
          : 'Quotation sent successfully!'
      );
      setTimeout(() => setQuoteSuccessMsg(null), 4000);
      void queryClient.invalidateQueries({ queryKey: ['admin-b2b-enquiries'] });
    },
  });

  const handleAgreementPdfUpload = async (file: File) => {
    setUploadError(null);
    setUploadingPdf(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'b2b-agreements');
      const token = adminTokenStorage.getAccessToken();
      const res = await fetch(`${API_BASE_URL}/uploads`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: { fileKey?: string; signedDownloadPath?: string };
      };
      if (!res.ok || !json.data?.fileKey) {
        throw new Error(json.message || 'Failed to upload agreement PDF');
      }
      const fk = json.data.fileKey;
      const origin = API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '');
      const fullUrl = /^https?:\/\//i.test(fk)
        ? fk
        : `${origin}${json.data.signedDownloadPath || ''}`;
      setAgreementPdf({
        fileKey: fk,
        url: fullUrl,
        name: file.name,
      });
    } catch (err) {
      setUploadError((err as Error).message || 'PDF upload failed');
    } finally {
      setUploadingPdf(false);
    }
  };

  const totalContractValueMinor = contracts.reduce(
    (sum, c) => sum + Number(c.monthlyEstimateMinor ?? 0),
    0
  );
  const activeContracts = contracts.filter(
    (c) => String(c.status).toUpperCase() === 'ACTIVE'
  ).length;
  const q = search.trim().toLowerCase();

  const filteredEnquiries = enquiries.filter((e) =>
    !q
      ? true
      : `${e.enquiryCode} ${e.businessName} ${e.contactPerson} ${e.mobile}`
          .toLowerCase()
          .includes(q)
  );
  const filteredContracts = contracts.filter((c) =>
    !q ? true : `${c.contractNumber} ${c.businessName}`.toLowerCase().includes(q)
  );
  const filteredInvoices = invoices.filter((i) =>
    !q ? true : `${i.invoiceNumber} ${i.businessName}`.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="B2B & Enterprise Water"
        subtitle="Manage corporate enquiries, send custom quotations, allocate contract suppliers, and issue GST invoices."
        icon={Building2}
        breadcrumb="B2B & Enterprise"
        actions={
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'enquiries' as const, label: 'Enquiries & Quotes', icon: Building2 },
              { id: 'contracts' as const, label: 'Contracts', icon: FileText },
              { id: 'invoices' as const, label: 'Invoices', icon: Receipt },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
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
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Enquiries" value={enquiries.length} tone="green" icon={Users} />
        <StatCard label="Active Contracts" value={activeContracts} tone="blue" icon={FileText} />
        <StatCard
          label="Contract Value"
          value={`₹${Math.round(totalContractValueMinor / 100).toLocaleString('en-IN')}`}
          tone="amber"
          icon={IndianRupee}
        />
        <StatCard label="Invoices Issued" value={invoices.length} tone="purple" icon={Calendar} />
      </div>

      {quoteSuccessMsg && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#065F46]">
          ✓ {quoteSuccessMsg}
        </div>
      )}

      {/* Sub Tabs */}
      <div className="overflow-hidden rounded-2xl border border-[#E2EAE6] bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF3F0] px-5 py-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'enquiries' as const, label: `B2B Enquiries (${enquiries.length})`, icon: Building2 },
              { id: 'societies' as const, label: `Society & Corporate (${societyRequests.length})`, icon: Users },
              { id: 'contracts' as const, label: `Contracts (${contracts.length})`, icon: FileText },
              { id: 'invoices' as const, label: `Invoices (${invoices.length})`, icon: Receipt },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#064E3B] text-white'
                      : 'text-slate-600 hover:bg-[#F4F8F6] hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-64 max-w-full">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by code, business, mobile..."
              className="w-full rounded-xl border border-[#DCE6E2] bg-[#F8FBFA] py-2 pl-9 pr-3 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {tab === 'enquiries' && (
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Code</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Business</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Category &amp; Water</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Requirement</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredEnquiries.map((e) => (
                  <tr key={String(e.id)} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3 font-mono font-bold text-[#059669]">
                      {String(e.enquiryCode)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A]">{String(e.businessName)}</div>
                      <div className="text-[11px] text-slate-500">
                        {String(e.contactPerson)} • {String(e.mobile)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0F172A]">
                        {String(e.businessCategory)}
                      </div>
                      <div className="text-[11px] text-slate-500">{String(e.waterCategory)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0F172A]">
                        {String(e.dailyTankerCount)} × {String(e.requiredTankerCapacity)} L/day
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {String(e.contractDurationMonths)} months
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={String(e.status)} tone="green" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAgreementPdf(null);
                            setUploadError(null);
                            setSelectedEnquiry(e);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#053E2F]"
                        >
                          <Send className="h-3 w-3" /> Send Quote
                        </button>
                        <button
                          type="button"
                          disabled={pushToBidMutation.isPending}
                          onClick={() => pushToBidMutation.mutate(String(e.id))}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                        >
                          Push to Quick Bid
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredEnquiries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No B2B enquiries yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'societies' && (
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Request Code</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Society / Org &amp; Address</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Authorised &amp; Site Contact</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Tanker &amp; Schedule</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Est. Monthly</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Action</th>
                </tr>
              </thead>
              <tbody>
                {societyRequests.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3 font-mono font-bold text-[#059669]">#{s.requestCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#0F172A]">{s.societyName}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.cityName}
                        {s.totalFlatsOrUnits ? ` • ${s.totalFlatsOrUnits} Units/Flats` : ''}
                        {s.registrationOrGstin ? ` • GSTIN: ${s.registrationOrGstin}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0F172A]">{s.authorisedPersonName}</div>
                      <div className="text-[11px] text-slate-500">{s.authorisedPersonMobile}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0F172A]">
                        {s.tankersPerDelivery} × {s.capacityLiters} L ({s.deliveriesPerWeek}×/wk)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.preferredTimeWindow} • {s.monthlyTrips} trips/mo
                      </div>
                    </td>
                    <td className="px-4 py-3 font-extrabold text-[#064E3B]">
                      ₹{Math.round((s.estimatedMonthlyMinor || 0) / 100).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <StatusPill
                          label={s.status.replace(/_/g, ' ')}
                          tone={s.status === 'APPROVED' ? 'green' : s.status === 'REJECTED' ? 'rose' : 'amber'}
                        />
                        {s.status === 'APPROVED' && (
                          <div className="text-[10px] font-bold text-slate-600">
                            Agreement:{' '}
                            {(s as unknown as { agreementStatus?: string }).agreementStatus === 'SIGNED'
                              ? 'Signed'
                              : (s as unknown as { agreementStatus?: string }).agreementStatus === 'PENDING_SIGNATURE'
                                ? 'Pending Sign'
                                : 'Not Sent'}
                          </div>
                        )}
                        {(s as unknown as { assignedSupplierName?: string }).assignedSupplierName && (
                          <div className="text-[10px] font-bold text-[#059669]">
                            Supplier: {(s as unknown as { assignedSupplierName?: string }).assignedSupplierName}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {s.status === 'PENDING_APPROVAL' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => reviewSocietyMutation.mutate({ id: s.id, status: 'APPROVED' })}
                            className="rounded-lg bg-[#064E3B] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#053E2F]"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewSocietyMutation.mutate({ id: s.id, status: 'REJECTED' })}
                            className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-100"
                          >
                            Reject
                          </button>
                        </div>
                      ) : s.status === 'APPROVED' ? (
                        (() => {
                          const linkedContract = contracts.find(
                            (c) => String(c.contractNumber) === `CNT-${s.requestCode}`
                          );
                          const advReq = Number(linkedContract?.advanceRequiredMinor ?? 0);
                          const advPaid = Number(linkedContract?.advancePaidMinor ?? 0);
                          const agSigned =
                            (s as unknown as { agreementStatus?: string }).agreementStatus === 'SIGNED';
                          const advanceCleared = agSigned && Boolean(linkedContract) && advPaid >= advReq;
                          return (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => navigate(`/agreements?targetType=SOCIETY&targetId=${s.id}`)}
                                className="rounded-lg bg-[#064E3B] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#053E2F]"
                              >
                                Send Agreement
                              </button>
                              <button
                                type="button"
                                disabled={!advanceCleared}
                                title={
                                  !agSigned
                                    ? 'Waiting for Customer to sign agreement'
                                    : !advanceCleared
                                      ? 'Waiting for Customer 30% advance payment'
                                      : 'Assign Supplier'
                                }
                                onClick={() => {
                                  setAssigningSocietyId(s.id);
                                  setSelectedSupplierId(allSuppliers[0]?.id ?? '');
                                }}
                                className="rounded-lg border border-[#CBEAD9] bg-[#EAFBF1] px-2.5 py-1.5 text-[11px] font-bold text-[#064E3B] hover:bg-[#D7F5E5] disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                {!agSigned
                                  ? 'Assign (Sign Pending)'
                                  : !advanceCleared
                                    ? 'Assign (30% Adv Pending)'
                                    : 'Assign Supplier'}
                              </button>
                              <button
                                type="button"
                                disabled={pushSocietyBidMutation.isPending}
                                onClick={() => pushSocietyBidMutation.mutate(s.id)}
                                className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
                              >
                                Place Bid
                              </button>
                            </div>
                          );
                        })()
                      ) : (
                        <span className="text-[11px] text-slate-400">Rejected</span>
                      )}
                    </td>
                  </tr>
                ))}
                {societyRequests.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      No society / corporate requests yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'contracts' && (
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Contract #</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Business</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Supply &amp; Dates</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Paid / Remaining</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredContracts.map((c) => {
                  const totalM = Number(c.monthlyEstimateMinor ?? 0);
                  const paidM = Number(c.advancePaidMinor ?? 0);
                  const remM = Math.max(0, totalM - paidM);
                  return (
                  <tr key={String(c.id)} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3 font-mono font-bold text-[#059669]">
                      {String(c.contractNumber)}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0F172A]">{String(c.businessName)}</td>
                    <td className="px-4 py-3">
                      <div>
                        {String(c.dailyTankerCount)} × {String(c.tankerCapacityLiters)} L • Done:{' '}
                        <b>{String(c.deliveriesCompleted ?? 0)}</b>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Due:{' '}
                        {c.endDate
                          ? new Date(String(c.endDate)).toLocaleDateString('en-IN')
                          : '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#059669]">
                        Paid: ₹{(paidM / 100).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] font-semibold text-amber-700">
                        Rem: ₹{(remM / 100).toLocaleString('en-IN')} / ₹{(totalM / 100).toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={String(c.status)} tone="green" />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingContract(c)}
                          className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          View Details
                        </button>
                        {Boolean(c.agreementPdfUrl) && (
                          <a
                            href={
                              /^https?:\/\//i.test(String(c.agreementPdfUrl))
                                ? String(c.agreementPdfUrl)
                                : `${API_BASE_URL.replace(/\/api\/v\d+\/?$/i, '')}${String(c.agreementPdfUrl)}`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CBEAD9] bg-[#EAFBF1] px-2.5 py-1.5 text-[11px] font-bold text-[#064E3B] hover:bg-[#D7F5E5]"
                          >
                            <Paperclip className="h-3 w-3" /> Attached PDF
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const w = window.open('', '_blank', 'width=800,height=650');
                            if (!w) return;
                            w.document.write(
                              `<html><head><title>Contract ${String(c.contractNumber)}</title></head><body style="font-family:sans-serif;padding:32px;color:#0F172A"><h1>TankerSeva B2B Supply Agreement</h1><p><b>Contract #:</b> ${String(c.contractNumber)}</p><p><b>Organization:</b> ${String(c.businessName)}</p><p><b>Supply:</b> ${String(c.dailyTankerCount)}x ${String(c.tankerCapacityLiters)}L (${String(c.waterCategory)})</p><p><b>Monthly Estimate:</b> ₹${(Number(c.monthlyEstimateMinor) / 100).toLocaleString('en-IN')}</p><p><b>Status:</b> ${String(c.status)}</p><hr/><p style="margin-top:40px">Authorized Signatory (TankerSeva) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Client Signature</p><script>window.print();</script></body></html>`
                            );
                            w.document.close();
                          }}
                          className="rounded-lg bg-[#064E3B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#053E2F]"
                        >
                          Agreement PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
                {filteredContracts.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No contracts created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {tab === 'invoices' && (
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="bg-[#E8F6EE] text-[#0F2A1F]">
                <tr>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Invoice #</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Business</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Period</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Total</th>
                  <th className="border border-[#B4CABF] px-4 py-3 font-bold">Status</th>
                  <th className="border border-[#B4CABF] px-4 py-3 text-right font-bold">PDF</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv) => (
                  <tr key={String(inv.id)} className="hover:bg-[#F5FBF8]">
                    <td className="px-4 py-3 font-mono font-bold text-[#059669]">
                      {String(inv.invoiceNumber)}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#0F172A]">
                      {String(inv.businessName)}
                    </td>
                    <td className="px-4 py-3">{String(inv.billingPeriodLabel)}</td>
                    <td className="px-4 py-3 font-bold text-[#0F172A]">
                      ₹{(Number(inv.totalAmountMinor) / 100).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill label={String(inv.status)} tone="blue" />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={sendInvoiceMutation.isPending}
                          onClick={() => sendInvoiceMutation.mutate(String(inv.id))}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CBEAD9] bg-[#EAFBF1] px-2.5 py-1.5 text-[11px] font-bold text-[#064E3B] hover:bg-[#D7F5E5]"
                        >
                          <Send className="h-3 w-3" /> Send Invoice
                        </button>
                        <button
                        type="button"
                        onClick={() => {
                          const w = window.open('', '_blank', 'width=800,height=650');
                          if (!w) return;
                          w.document.write(
                            `<html><head><title>Invoice ${String(inv.invoiceNumber)}</title><style>body{font-family:system-ui,sans-serif;padding:36px;color:#0F172A;max-width:780px;margin:auto}header{display:flex;justify-content:space-between;border-bottom:3px solid #064E3B;padding-bottom:16px;margin-bottom:24px}h1{margin:0;color:#064E3B;font-size:24px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #DCE6E2;padding:10px;text-align:left;font-size:13px}th{background:#E8F6EE;color:#0F2A1F}.total{font-size:18px;font-weight:800;color:#064E3B;text-align:right;margin-top:16px}</style></head><body><header><div><h1>TANKERSEVA</h1><p style="margin:4px 0 0;font-size:12px;color:#64748B">Pani On Demand • Tax Invoice</p></div><div style="text-align:right;font-size:13px"><div><b>Invoice #:</b> ${String(inv.invoiceNumber)}</div><div><b>Status:</b> ${String(inv.status)}</div></div></header><p><b>Billed To:</b> ${String(inv.businessName)}</p><p><b>Billing Period:</b> ${String(inv.billingPeriodLabel)}</p><table><thead><tr><th>Description</th><th>Period</th><th>Amount</th></tr></thead><tbody><tr><td>Bulk Water Tanker Supply</td><td>${String(inv.billingPeriodLabel)}</td><td>₹${(Number(inv.totalAmountMinor) / 100).toLocaleString('en-IN')}</td></tr></tbody></table><div class="total">Total Payable: ₹${(Number(inv.totalAmountMinor) / 100).toLocaleString('en-IN')}</div><p style="margin-top:36px;font-size:11px;color:#64748B">This is a system-generated Tax Invoice from TankerSeva.</p><script>window.print();</script></body></html>`
                          );
                          w.document.close();
                        }}
                        className="rounded-lg bg-[#064E3B] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#053E2F]"
                      >
                        Invoice PDF
                      </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredInvoices.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                      No B2B invoices generated yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE6E2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Send Quotation — {String(selectedEnquiry.businessName)}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
                className="rounded-lg bg-slate-100 p-1 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600">Per Tanker Price (paise)</label>
                  <input
                    className="mt-1 w-full rounded-xl px-3 py-2"
                    value={quoteForm.perTankerPriceMinor}
                    onChange={(e) =>
                      setQuoteForm({ ...quoteForm, perTankerPriceMinor: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600">Monthly Estimate (paise)</label>
                  <input
                    className="mt-1 w-full rounded-xl px-3 py-2"
                    value={quoteForm.monthlyEstimateMinor}
                    onChange={(e) =>
                      setQuoteForm({ ...quoteForm, monthlyEstimateMinor: e.target.value })
                    }
                  />
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-600">Payment Terms</label>
                <input
                  className="mt-1 w-full rounded-xl px-3 py-2"
                  value={quoteForm.paymentTerms}
                  onChange={(e) => setQuoteForm({ ...quoteForm, paymentTerms: e.target.value })}
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Service Level Terms</label>
                <input
                  className="mt-1 w-full rounded-xl px-3 py-2"
                  value={quoteForm.serviceLevelTerms}
                  onChange={(e) =>
                    setQuoteForm({ ...quoteForm, serviceLevelTerms: e.target.value })
                  }
                />
              </div>

              {/* Attach Agreement PDF */}
              <div className="rounded-xl border border-dashed border-[#CBEAD9] bg-[#F6FCF9] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-[#0F172A]">
                    <Paperclip className="h-3.5 w-3.5 text-[#059669]" />
                    Attach Agreement PDF
                  </div>
                  <span className="text-[10px] font-medium text-slate-500">
                    Sent along with quotation
                  </span>
                </div>

                {!agreementPdf ? (
                  <label className="mt-2.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#DCE6E2] bg-white px-3 py-2.5 text-xs font-bold text-[#064E3B] transition hover:bg-[#EAFBF1]">
                    {uploadingPdf ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Uploading Agreement PDF...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        Choose Agreement PDF (.pdf)
                      </>
                    )}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      disabled={uploadingPdf}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleAgreementPdfUpload(file);
                        e.target.value = '';
                      }}
                    />
                  </label>
                ) : (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#CBEAD9] bg-white px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-[#059669]" />
                      <span className="truncate font-semibold text-[#0F172A]">
                        {agreementPdf.name}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <a
                        href={agreementPdf.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#EAFBF1] px-2 py-1 text-[10px] font-bold text-[#064E3B] hover:bg-[#D7F5E5]"
                      >
                        <ExternalLink className="h-3 w-3" /> Preview
                      </a>
                      <button
                        type="button"
                        onClick={() => setAgreementPdf(null)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                        title="Remove PDF"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {uploadError && (
                  <p className="mt-1.5 text-[11px] font-semibold text-rose-600">{uploadError}</p>
                )}
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
                className="rounded-xl border border-[#DCE6E2] px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendQuoteMutation.isPending || uploadingPdf}
                onClick={() =>
                  sendQuoteMutation.mutate({
                    enquiryId: selectedEnquiry.id,
                    waterCategory: selectedEnquiry.waterCategory,
                    tankerCapacityLiters: Number(selectedEnquiry.requiredTankerCapacity),
                    dailyTankerCount: Number(selectedEnquiry.dailyTankerCount),
                    deliveryScheduleLabel: String(selectedEnquiry.preferredDeliveryTime),
                    perTankerPriceMinor: Number(quoteForm.perTankerPriceMinor),
                    deliveryChargeMinor: Number(quoteForm.deliveryChargeMinor),
                    taxPercent: Number(quoteForm.taxPercent),
                    monthlyEstimateMinor: Number(quoteForm.monthlyEstimateMinor),
                    contractDurationMonths: Number(selectedEnquiry.contractDurationMonths),
                    paymentTerms: quoteForm.paymentTerms,
                    serviceLevelTerms: quoteForm.serviceLevelTerms,
                    validUntil: quoteForm.validUntil,
                    ...(agreementPdf
                      ? {
                          agreementPdfFileKey: agreementPdf.fileKey,
                          agreementPdfUrl: agreementPdf.url,
                          agreementPdfName: agreementPdf.name,
                        }
                      : {}),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white hover:bg-[#053E2F] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sendQuoteMutation.isPending
                  ? 'Sending...'
                  : agreementPdf
                    ? 'Send Quotation & PDF'
                    : 'Send Quotation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingContract && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2EAE6] pb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Contract Details — {String(viewingContract.contractNumber)}
              </h3>
              <button
                type="button"
                onClick={() => setViewingContract(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Organization</span><span className="font-bold">{String(viewingContract.businessName)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Tanker Spec</span><span className="font-bold">{String(viewingContract.dailyTankerCount)} × {String(viewingContract.tankerCapacityLiters)} L</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Deliveries Completed</span><span className="font-bold">{String(viewingContract.deliveriesCompleted ?? 0)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Start Date</span><span className="font-bold">{viewingContract.startDate ? new Date(String(viewingContract.startDate)).toLocaleDateString('en-IN') : '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Due / End Date</span><span className="font-bold">{viewingContract.endDate ? new Date(String(viewingContract.endDate)).toLocaleDateString('en-IN') : '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Total Contract Value</span><span className="font-bold">₹{(Number(viewingContract.monthlyEstimateMinor ?? 0) / 100).toLocaleString('en-IN')}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Advance Required ({String(viewingContract.advancePercent ?? 30)}%)</span><span className="font-bold">₹{(Number(viewingContract.advanceRequiredMinor ?? 0) / 100).toLocaleString('en-IN')}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Paid Amount</span><span className="font-bold text-[#059669]">₹{(Number(viewingContract.advancePaidMinor ?? 0) / 100).toLocaleString('en-IN')}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Remaining Amount</span><span className="font-bold text-amber-700">₹{(Math.max(0, Number(viewingContract.monthlyEstimateMinor ?? 0) - Number(viewingContract.advancePaidMinor ?? 0)) / 100).toLocaleString('en-IN')}</span></div>
              {viewingContract.notes ? (
                <div className="rounded-xl bg-slate-50 p-2.5 text-slate-600">{String(viewingContract.notes)}</div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {assigningSocietyId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2EAE6] pb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A]">Assign Supplier to Society Contract</h3>
              <button
                type="button"
                onClick={() => setAssigningSocietyId(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Select Verified Supplier *
              </label>
              <select
                value={selectedSupplierId}
                onChange={(e) => setSelectedSupplierId(e.target.value)}
                className="w-full rounded-xl border border-[#DCE6E2] px-3 py-2.5 text-xs"
              >
                <option value="">-- Choose Supplier --</option>
                {allSuppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.businessName} — {sup.ownerName} ({sup.mobile}) [{sup.verificationStatus}]
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssigningSocietyId(null)}
                  className="rounded-xl border border-[#DCE6E2] px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!selectedSupplierId || assignSocietySupplierMutation.isPending}
                  onClick={() =>
                    assignSocietySupplierMutation.mutate({
                      societyId: assigningSocietyId,
                      supplierId: selectedSupplierId,
                    })
                  }
                  className="rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#053E2F] disabled:opacity-50"
                >
                  {assignSocietySupplierMutation.isPending ? 'Assigning...' : 'Confirm & Assign'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
