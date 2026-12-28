import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  Printer,
  Send,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { PageHeader, StatusPill } from '../components/AdminUi';
import { adminApi, adminHttpClient, adminTokenStorage, API_BASE_URL } from '../services/api';

const B2B_TEMPLATE = `1. PARTIES & AGREEMENT DETAILS
Service Provider: TankerSeva Operating Entity
Customer Organisation: [Organization Name]
Site / Delivery Address: [Site Address]

2. SERVICE DESCRIPTION & ORDERING
TankerSeva will coordinate or provide bulk water tanker deliveries to the Customer at the agreed site(s), capacity, and schedule.

3. WATER CATEGORY, QUALITY & CUSTOMER USE
Water Type: Potable / Domestic / Construction (as specified per order). Non-potable water shall not be used for drinking.

4. PRICING, TAXES & PAYMENT
20% Advance / Agreed Payment Terms. Taxes/GST applicable as per valid Tax Invoice.

5. CANCELLATION, LIABILITY & DISPUTES
Governed by the laws of India. Subject to agreed jurisdiction.`;

const SUPPLIER_TEMPLATE = `1. PARTIES & SUPPLIER PROFILE
TankerSeva Operating Entity & Supplier Legal/Trade Name: [Supplier Name]
PAN / GSTIN: [PAN / GSTIN]

2. PURPOSE, ROLE & PLATFORM RELATIONSHIP
Supplier is an independent service provider fulfilling accepted water tanker orders through TankerSeva.

3. ONBOARDING, KYC & VEHICLE COMPLIANCE
Supplier shall maintain valid RC, Insurance, Fitness, Permit, Driving Licence, and lawful water source records.

4. PRICING, PLATFORM FEES & SETTLEMENT
Platform commission/fee and settlement cycle as configured in Admin Commercial Policy.

5. SIGNATURES & DECLARATION
Supplier confirms all submitted documents are genuine and agrees to TankerSeva Partner terms.`;

interface AgreementRow {
  id: string;
  templateType: 'B2B' | 'SUPPLIER' | 'SOCIETY' | 'BID';
  targetType: 'GENERAL' | 'SOCIETY' | 'B2B_ENQUIRY' | 'SUPPLIER' | 'BID';
  targetId?: string;
  targetLabel?: string;
  title: string;
  partyName: string;
  partyPhone: string;
  effectiveDate: string;
  body: string;
  attachmentUrl?: string;
}

export function CustomAgreementsPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialTargetType = (searchParams.get('targetType') as 'GENERAL' | 'SOCIETY' | 'B2B_ENQUIRY' | 'SUPPLIER' | 'BID') || 'SOCIETY';
  const initialTargetId = searchParams.get('targetId') || '';

  const [templateType, setTemplateType] = useState<'B2B' | 'SUPPLIER' | 'SOCIETY' | 'BID'>('B2B');
  const [targetType, setTargetType] = useState<'GENERAL' | 'SOCIETY' | 'B2B_ENQUIRY' | 'SUPPLIER' | 'BID'>(initialTargetType);
  const [targetId, setTargetId] = useState(initialTargetId);
  const [title, setTitle] = useState('TANKERSEVA B2B BULK WATER SUPPLY SERVICE AGREEMENT');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [body, setBody] = useState(B2B_TEMPLATE);
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const { data: agreementsRes } = useQuery({
    queryKey: ['admin-custom-agreements'],
    queryFn: () => adminHttpClient.get<AgreementRow[]>('/admin/agreements'),
  });
  const agreements = agreementsRes?.data ?? [];

  const { data: societiesRes } = useQuery({
    queryKey: ['admin-society-plans-for-agreement'],
    queryFn: () => adminApi.admin.listSocietyPlans(),
  });
  const societies = societiesRes?.data ?? [];

  const { data: b2bRes } = useQuery({
    queryKey: ['admin-b2b-for-agreement'],
    queryFn: () => adminHttpClient.get<Array<{ id: string; enquiryCode: string; businessName: string; mobile: string }>>('/b2b/admin/enquiries'),
  });
  const b2bList = b2bRes?.data ?? [];

  const { data: suppliersRes } = useQuery({
    queryKey: ['admin-suppliers-for-agreement'],
    queryFn: () => adminApi.admin.listSuppliers(),
  });
  const suppliers = suppliersRes?.data?.items ?? [];

  useEffect(() => {
    if (!initialTargetId || initialTargetType !== 'SOCIETY' || societies.length === 0) return;
    const s = societies.find((x) => x.id === initialTargetId);
    if (!s) return;
    const sAny = s as unknown as {
      fullAddress?: string;
      authorisedPersonMobile?: string;
      siteContactMobile?: string;
    };
    setPartyName(s.societyName);
    setPartyPhone(sAny.authorisedPersonMobile || sAny.siteContactMobile || '');
    setTitle(`TANKERSEVA BULK WATER SUPPLY AGREEMENT — ${s.societyName.toUpperCase()}`);
    setBody(
      `1. PARTIES & AGREEMENT DETAILS
Service Provider: TankerSeva Operating Entity
Customer Organisation / Society: ${s.societyName} (#${s.requestCode})
Site / Delivery Address: ${sAny.fullAddress || s.cityName}
Authorised Signatory: ${s.authorisedPersonName} (${sAny.authorisedPersonMobile || ''})

2. SERVICE DESCRIPTION & REQUIREMENT
Supply: ${s.tankersPerDelivery} × ${s.capacityLiters} L Tanker (${s.deliveriesPerWeek}x/week, ${s.monthlyTrips} trips/month)
Preferred Window: ${s.preferredTimeWindow}

3. ESTIMATED MONTHLY BILLING
Estimated Monthly Value: ₹${Math.round((s.estimatedMonthlyMinor || 0) / 100).toLocaleString('en-IN')}/month

4. WATER CATEGORY, QUALITY & PAYMENT
Verified tanker supply with Gate PIN delivery confirmation and consolidated monthly GST invoice.

5. SIGNATURES & ACCEPTANCE
Valid upon digital acceptance by Customer Authorised Signatory.`
    );
  }, [initialTargetId, initialTargetType, societies]);

  const switchTemplate = (type: 'B2B' | 'SUPPLIER') => {
    setTemplateType(type);
    if (type === 'B2B') {
      setTitle('TANKERSEVA B2B BULK WATER SUPPLY SERVICE AGREEMENT');
      setBody(B2B_TEMPLATE);
    } else {
      setTitle('TANKERSEVA SUPPLIER / TANKER PARTNER SERVICE AGREEMENT');
      setBody(SUPPLIER_TEMPLATE);
    }
  };

  const getTargetLabel = () => {
    if (!targetId) return 'General Template';
    if (targetType === 'SOCIETY') {
      const s = societies.find((x) => x.id === targetId);
      return s ? `Society: ${s.societyName}` : targetId;
    }
    if (targetType === 'B2B_ENQUIRY') {
      const b = b2bList.find((x) => x.id === targetId);
      return b ? `B2B: ${b.businessName} (${b.enquiryCode})` : targetId;
    }
    if (targetType === 'SUPPLIER') {
      const sp = suppliers.find((x) => x.id === targetId);
      return sp ? `Supplier: ${sp.businessName}` : targetId;
    }
    return targetId;
  };

  const handleUploadPdf = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', 'agreements');
      const token = await adminTokenStorage.getAccessToken();
      const res = await fetch(`${API_BASE_URL}/uploads`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const json = (await res.json()) as { data?: { url?: string; signedDownloadPath?: string } };
      if (!res.ok || !json.data) throw new Error('Upload failed');
      const raw = json.data.url || json.data.signedDownloadPath || '';
      const resolved =
        raw && !/^https?:\/\//i.test(raw) ? `${API_BASE_URL.replace(/\/api\/v1$/, '')}${raw}` : raw;
      setAttachmentUrl(resolved);
      setUploadedFileName(file.name);
      showToast(`Uploaded: ${file.name}`);
    } catch {
      showToast('Failed to upload PDF');
    } finally {
      setUploading(false);
    }
  };

  const saveAgreementMutation = useMutation({
    mutationFn: () =>
      adminHttpClient.post('/admin/agreements', {
        templateType,
        targetType,
        targetId: targetId || undefined,
        targetLabel: getTargetLabel(),
        title: title.trim(),
        partyName: partyName.trim(),
        partyPhone: partyPhone.trim(),
        effectiveDate,
        body,
        attachmentUrl: attachmentUrl || undefined,
      }),
    onSuccess: () => {
      showToast('Agreement saved & sent successfully!');
      void queryClient.invalidateQueries({ queryKey: ['admin-custom-agreements'] });
    },
    onError: (err) => {
      showToast(`Error: ${(err as { message?: string })?.message || 'Failed to save agreement'}`);
    },
  });

  const deleteAgreementMutation = useMutation({
    mutationFn: (id: string) => adminHttpClient.delete(`/admin/agreements/${id}`),
    onSuccess: () => {
      showToast('Agreement deleted.');
      void queryClient.invalidateQueries({ queryKey: ['admin-custom-agreements'] });
    },
  });

  const handlePrintPdf = () => {
    const w = window.open('', '_blank', 'width=850,height=700');
    if (!w) return;
    w.document.write(
      `<html><head><title>${title}</title><style>body{font-family:system-ui,sans-serif;padding:36px;color:#0F172A;max-width:800px;margin:auto;line-height:1.6}header{border-bottom:3px solid #064E3B;padding-bottom:12px;margin-bottom:20px}h1{margin:0;font-size:20px;color:#064E3B}pre{white-space:pre-wrap;font-family:inherit;font-size:13px}.sig{display:flex;justify-content:space-between;margin-top:48px;border-top:1px solid #DCE6E2;padding-top:16px;font-size:13px}</style></head><body><header><h1>${title}</h1><p style="margin:4px 0 0;font-size:12px;color:#64748B">Effective Date: ${effectiveDate} · Party: ${partyName || '____________________'} (${partyPhone || '__________'})</p></header><pre>${body}</pre><div class="sig"><div><b>Authorized Signatory</b><br/>TankerSeva Operating Entity</div><div><b>Party Signature &amp; Seal</b><br/>${partyName || '____________________'}</div></div><script>window.print();</script></body></html>`
    );
    w.document.close();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Custom Agreements"
        subtitle="Create, customize, assign to Society / Supplier / B2B / Bid, and send agreements live to App & Website."
        icon={FileText}
        breadcrumb="Custom Agreements"
        actions={
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
          >
            <Printer className="h-3.5 w-3.5" />
            Generate &amp; Print PDF
          </button>
        }
      />

      {toast && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#064E3B]">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => switchTemplate('B2B')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
            templateType === 'B2B'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Building2 className="h-4 w-4" />
          B2B / Society Agreement
        </button>
        <button
          type="button"
          onClick={() => switchTemplate('SUPPLIER')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
            templateType === 'SUPPLIER'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'border border-[#DCE6E2] bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Users className="h-4 w-4" />
          Supplier / Partner Agreement
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Editor Card */}
        <div className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card lg:col-span-8">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#DFF6EA] text-[#059669]">
              <FileText className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-extrabold text-[#0F172A]">Create, Assign &amp; Send Agreement</h2>
          </div>

          <div className="grid gap-3 rounded-xl border border-[#CBEAD9] bg-[#F4FBF7] p-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#064E3B]">
                Assign / Send To *
              </label>
              <select
                value={targetType}
                onChange={(e) => {
                  setTargetType(e.target.value as typeof targetType);
                  setTargetId('');
                }}
                className="w-full rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="SOCIETY">Society Plan Request</option>
                <option value="SUPPLIER">Supplier / Fleet Partner</option>
                <option value="B2B_ENQUIRY">B2B / Enterprise Enquiry</option>
                <option value="BID">Quick Bid / Auction</option>
                <option value="GENERAL">General Agreement</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#064E3B]">
                Select Specific Society / Supplier / Enquiry
              </label>
              <select
                value={targetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTargetId(id);
                  if (targetType === 'SOCIETY') {
                    const s = societies.find((x) => x.id === id);
                    if (s) {
                      setPartyName(s.societyName);
                      setPartyPhone(
                        (s as unknown as { authorisedPersonMobile?: string; siteContactMobile?: string })
                          .authorisedPersonMobile ||
                          (s as unknown as { siteContactMobile?: string }).siteContactMobile ||
                          ''
                      );
                    }
                  } else if (targetType === 'SUPPLIER') {
                    const sp = suppliers.find((x) => x.id === id);
                    if (sp) {
                      setPartyName(sp.businessName);
                      setPartyPhone(sp.ownerName || '');
                    }
                  } else if (targetType === 'B2B_ENQUIRY') {
                    const b = b2bList.find((x) => x.id === id);
                    if (b) {
                      setPartyName(b.businessName);
                      setPartyPhone(b.mobile || '');
                    }
                  }
                }}
                disabled={targetType === 'GENERAL'}
                className="w-full rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs"
              >
                <option value="">-- Select Target --</option>
                {targetType === 'SOCIETY' &&
                  societies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.societyName} ({s.status})
                    </option>
                  ))}
                {targetType === 'SUPPLIER' &&
                  suppliers.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.businessName} — {sp.ownerName}
                    </option>
                  ))}
                {targetType === 'B2B_ENQUIRY' &&
                  b2bList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.enquiryCode} — {b.businessName}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Party / Organization Name *
              </label>
              <input
                type="text"
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder="Party or Society Name"
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact Mobile / Email *
              </label>
              <input
                type="text"
                value={partyPhone}
                onChange={(e) => setPartyPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Effective Date *
              </label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full rounded-xl px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Agreement Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs font-bold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Agreement Clauses (Fully Customizable) *
            </label>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl px-3 py-2.5 font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {uploadedFileName ? `Uploaded: ${uploadedFileName}` : 'Upload Signed Agreement PDF'}
              <input
                type="file"
                accept="application/pdf,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUploadPdf(file);
                }}
              />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2 text-xs font-bold text-[#064E3B] hover:bg-[#D7F5E5]"
              >
                <Printer className="h-3.5 w-3.5" />
                Export PDF
              </button>
              <button
                type="button"
                disabled={saveAgreementMutation.isPending}
                onClick={() => saveAgreementMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
              >
                <Send className="h-3.5 w-3.5" />
                {saveAgreementMutation.isPending ? 'Sending...' : 'Save & Send Agreement'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card">
            <div className="mb-3 flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#059669]" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">Agreement Templates</h3>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => switchTemplate('B2B')}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                  templateType === 'B2B'
                    ? 'border-[#059669] bg-[#EAFBF1]'
                    : 'border-[#DCE6E2] hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-[#0F172A]">B2B Bulk Supply Agreement</div>
                  <div className="text-[11px] text-slate-500">For societies, hospitals &amp; industrial clients</div>
                </div>
                {templateType === 'B2B' && <Check className="h-4 w-4 text-[#059669]" />}
              </button>

              <button
                type="button"
                onClick={() => switchTemplate('SUPPLIER')}
                className={`flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                  templateType === 'SUPPLIER'
                    ? 'border-[#059669] bg-[#EAFBF1]'
                    : 'border-[#DCE6E2] hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-[#0F172A]">Supplier / Partner Agreement</div>
                  <div className="text-[11px] text-slate-500">For tanker suppliers &amp; fleet owners</div>
                </div>
                {templateType === 'SUPPLIER' && <Check className="h-4 w-4 text-[#059669]" />}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#CBEAD9] bg-[#F4FBF7] p-5">
            <h3 className="text-xs font-extrabold text-[#064E3B]">Saved &amp; Sent Agreements ({agreements.length})</h3>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {agreements.length === 0 ? (
                <p className="text-[11px] text-slate-500">No agreements saved yet.</p>
              ) : (
                agreements.map((ag) => (
                  <div
                    key={ag.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-[#DCE6E2] bg-white p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[#0F172A]">{ag.title}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <StatusPill label={ag.targetLabel || ag.targetType} tone="green" />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAgreementMutation.mutate(ag.id)}
                      className="rounded-lg bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="mt-3 space-y-1 text-[11px] text-slate-600">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" /> Syncs directly to Society / Supplier / Bid
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
