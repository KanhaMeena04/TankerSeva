import { useState } from 'react';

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
      `<html><head><title>${title}</title><style>body{font-family:system-ui,sans-serif;padding:36px;color:#123456;max-width:800px;margin:auto;line-height:1.6}header{border-bottom:3px solid #0878C9;padding-bottom:12px;margin-bottom:20px}h1{margin:0;font-size:20px;color:#0878C9}pre{white-space:pre-wrap;font-family:inherit;font-size:13px}.sig{display:flex;justify-content:space-between;margin-top:48px;border-top:1px solid #D9E8EF;padding-top:16px;font-size:13px}</style></head><body><header><h1>${title}</h1><p style="margin:4px 0 0;font-size:12px;color:#64748B">Effective Date: ${effectiveDate} · Party: ${partyName || '____________________'} (${partyPhone || '__________'})</p></header><pre>${body}</pre><div class="sig"><div><b>Authorized Signatory</b><br/>TankerSeva Operating Entity</div><div><b>Party Signature &amp; Seal</b><br/>${partyName || '____________________'}</div></div><script>window.print();</script></body></html>`
    );
    w.document.close();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#123456]">Custom Agreements</h1>
          <p className="text-sm text-[#64748B]">
            Create, customize, print/export PDF, or upload signed B2B &amp; Supplier agreements.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePrintPdf}
          className="rounded-xl bg-[#0878C9] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0663A8]"
        >
          Generate &amp; Print PDF
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => switchTemplate('B2B')}
          className={`rounded-lg px-4 py-2 text-xs font-bold ${
            templateType === 'B2B' ? 'bg-[#0878C9] text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          B2B Bulk Supply Agreement
        </button>
        <button
          type="button"
          onClick={() => switchTemplate('SUPPLIER')}
          className={`rounded-lg px-4 py-2 text-xs font-bold ${
            templateType === 'SUPPLIER' ? 'bg-[#0878C9] text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Supplier / Partner Agreement
        </button>
      </div>

      <div className="grid gap-4 rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[#123456]">Party / Organization Name</label>
            <input
              type="text"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder="Enter organization or supplier name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#123456]">Contact Mobile / Email</label>
            <input
              type="text"
              value={partyPhone}
              onChange={(e) => setPartyPhone(e.target.value)}
              placeholder="Enter mobile or email"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[#123456]">Effective Date</label>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#123456]">Agreement Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-[#123456]">
            Agreement Clauses (Fully Customizable)
          </label>
          <textarea
            rows={14}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs leading-relaxed"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-[#0878C9] px-3 py-2 text-xs font-bold text-[#0878C9] hover:bg-sky-50">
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
              <span className="text-xs font-semibold text-emerald-700">
                Attached: {uploadedFileName}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            Export / Print Agreement PDF →
          </button>
        </div>
      </div>
    </div>
  );
}
