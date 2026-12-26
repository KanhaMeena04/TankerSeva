import { useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Printer,
  Upload,
  Users,
} from 'lucide-react';
import { PageHeader } from '../components/AdminUi';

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

export function CustomAgreementsPage() {
  const [templateType, setTemplateType] = useState<'B2B' | 'SUPPLIER'>('B2B');
  const [title, setTitle] = useState('TANKERSEVA B2B BULK WATER SUPPLY SERVICE AGREEMENT');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [body, setBody] = useState(B2B_TEMPLATE);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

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
        subtitle="Create, customize, print/export PDF, or upload signed B2B & supplier agreements."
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
          B2B Bulk Supply Agreement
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
            <h2 className="text-sm font-extrabold text-[#0F172A]">Create / Edit Agreement</h2>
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
                placeholder="ABC Constructions Pvt. Ltd."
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
              rows={13}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl p-3.5 font-mono text-xs leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF3F0] pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#064E3B] px-3.5 py-2 text-xs font-bold text-[#064E3B] transition hover:bg-[#EAFBF1]">
                <Upload className="h-3.5 w-3.5" />
                Upload Signed Agreement PDF
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setUploadedFileName(file.name);
                  }}
                />
              </label>
              {uploadedFileName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-semibold text-[#15803D]">
                  <CheckCircle2 className="h-3 w-3" /> {uploadedFileName}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
            >
              <Printer className="h-3.5 w-3.5" />
              Export / Print Agreement PDF
            </button>
          </div>
        </div>

        {/* Right Templates & Checklist */}
        <div className="space-y-5 lg:col-span-4">
          <div className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DFF6EA] text-[#059669]">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">Agreement Templates</h3>
                <p className="text-[11px] text-slate-500">
                  Use pre-defined templates and customize as needed.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => switchTemplate('B2B')}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                templateType === 'B2B'
                  ? 'border-[#86EFAC] bg-[#EAFBF1]'
                  : 'border-[#E2EAE6] bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                <div>
                  <div className="text-xs font-bold text-[#0F172A]">B2B Bulk Supply Agreement</div>
                  <div className="text-[11px] text-slate-500">
                    For construction, industrial and bulk supply clients
                  </div>
                </div>
              </div>
              {templateType === 'B2B' && (
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#064E3B] text-white">
                  <Check className="h-3 w-3" />
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTemplate('SUPPLIER')}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                templateType === 'SUPPLIER'
                  ? 'border-[#86EFAC] bg-[#EAFBF1]'
                  : 'border-[#E2EAE6] bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                <div>
                  <div className="text-xs font-bold text-[#0F172A]">
                    Supplier / Partner Agreement
                  </div>
                  <div className="text-[11px] text-slate-500">
                    For tanker suppliers, fleet owners and service partners
                  </div>
                </div>
              </div>
              {templateType === 'SUPPLIER' && (
                <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#064E3B] text-white">
                  <Check className="h-3 w-3" />
                </div>
              )}
            </button>
          </div>

          <div className="rounded-2xl border border-[#CBEAD9] bg-gradient-to-br from-[#EAFBF1] to-[#DFF6EA] p-5">
            <h3 className="text-sm font-extrabold text-[#0F172A]">Standardize Your Agreements</h3>
            <ul className="mt-3 space-y-2 text-xs font-medium text-[#065F46]">
              {[
                'Customizable legal templates',
                'Export / Print as PDF',
                'Upload signed agreements',
                'Consistent TankerSeva terms',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
