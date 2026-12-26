import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, FileText, Receipt, Send } from 'lucide-react';
import { adminHttpClient as adminApi } from '../services/api';

type Tab = 'enquiries' | 'contracts' | 'invoices';

export function B2BManagementPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('enquiries');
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

  const sendQuoteMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => adminApi.post('/b2b/admin/quotations', payload),
    onSuccess: () => {
      setSelectedEnquiry(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-b2b-enquiries'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#123456]">B2B & Enterprise Water</h1>
          <p className="text-sm text-[#64748B]">
            Manage corporate enquiries, send custom quotations, allocate contract suppliers, and issue GST invoices.
          </p>
        </div>
        <div className="flex gap-2 rounded-xl border border-[#D9E8EF] bg-white p-1">
          {[
            { id: 'enquiries', label: 'Enquiries & Quotes', icon: Building2 },
            { id: 'contracts', label: 'Contracts', icon: FileText },
            { id: 'invoices', label: 'Invoices', icon: Receipt },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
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

      {tab === 'enquiries' && (
        <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-[#123456]">B2B Enquiries ({enquiries.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D9E8EF] text-xs uppercase text-[#64748B]">
                  <th className="py-3 pr-4">Code</th>
                  <th className="py-3 pr-4">Business</th>
                  <th className="py-3 pr-4">Category & Water</th>
                  <th className="py-3 pr-4">Requirement</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9E8EF]">
                {enquiries.map((e) => (
                  <tr key={String(e.id)}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0878C9]">{String(e.enquiryCode)}</td>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#123456]">{String(e.businessName)}</div>
                      <div className="text-xs text-[#64748B]">{String(e.contactPerson)} • {String(e.mobile)}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="text-[#123456]">{String(e.businessCategory)}</div>
                      <div className="text-xs text-[#64748B]">{String(e.waterCategory)}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <div>{String(e.dailyTankerCount)}x {String(e.requiredTankerCapacity)}L/day</div>
                      <div className="text-xs text-[#64748B]">{String(e.contractDurationMonths)} months</div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-[#D8F5F0] px-2.5 py-1 text-xs font-semibold text-[#009F9A]">
                        {String(e.status)}
                      </span>
                    </td>
                    <td className="py-3">
                      <button
                        onClick={() => setSelectedEnquiry(e)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#009F9A] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                      >
                        <Send className="h-3.5 w-3.5" /> Send Quote
                      </button>
                    </td>
                  </tr>
                ))}
                {enquiries.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#64748B]">No B2B enquiries yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'contracts' && (
        <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-[#123456]">Active & Past Contracts ({contracts.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D9E8EF] text-xs uppercase text-[#64748B]">
                  <th className="py-3 pr-4">Contract #</th>
                  <th className="py-3 pr-4">Business</th>
                  <th className="py-3 pr-4">Supply</th>
                  <th className="py-3 pr-4">Monthly Est.</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9E8EF]">
                {contracts.map((c) => (
                  <tr key={String(c.id)}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0878C9]">{String(c.contractNumber)}</td>
                    <td className="py-3 pr-4 font-semibold text-[#123456]">{String(c.businessName)}</td>
                    <td className="py-3 pr-4">{String(c.dailyTankerCount)}x {String(c.tankerCapacityLiters)}L ({String(c.waterCategory)})</td>
                    <td className="py-3 pr-4 font-semibold">₹{(Number(c.monthlyEstimateMinor) / 100).toLocaleString('en-IN')}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-[#D8F5F0] px-2.5 py-1 text-xs font-semibold text-[#009F9A]">{String(c.status)}</span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const w = window.open('', '_blank', 'width=800,height=650');
                          if (!w) return;
                          w.document.write(`<html><head><title>Contract ${String(c.contractNumber)}</title></head><body style="font-family:sans-serif;padding:32px;color:#123456"><h1>TankerSeva B2B Supply Agreement</h1><p><b>Contract #:</b> ${String(c.contractNumber)}</p><p><b>Organization:</b> ${String(c.businessName)}</p><p><b>Supply:</b> ${String(c.dailyTankerCount)}x ${String(c.tankerCapacityLiters)}L (${String(c.waterCategory)})</p><p><b>Monthly Estimate:</b> ₹${(Number(c.monthlyEstimateMinor) / 100).toLocaleString('en-IN')}</p><p><b>Status:</b> ${String(c.status)}</p><hr/><p style="margin-top:40px">Authorized Signatory (TankerSeva) &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Client Signature</p><script>window.print();</script></body></html>`);
                          w.document.close();
                        }}
                        className="rounded-lg bg-[#0878C9] px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Agreement PDF
                      </button>
                    </td>
                  </tr>
                ))}
                {contracts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#64748B]">No contracts created yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'invoices' && (
        <div className="rounded-2xl border border-[#D9E8EF] bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-[#123456]">B2B Consolidated Invoices ({invoices.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D9E8EF] text-xs uppercase text-[#64748B]">
                  <th className="py-3 pr-4">Invoice #</th>
                  <th className="py-3 pr-4">Business</th>
                  <th className="py-3 pr-4">Period</th>
                  <th className="py-3 pr-4">Total</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9E8EF]">
                {invoices.map((inv) => (
                  <tr key={String(inv.id)}>
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#0878C9]">{String(inv.invoiceNumber)}</td>
                    <td className="py-3 pr-4 font-semibold text-[#123456]">{String(inv.businessName)}</td>
                    <td className="py-3 pr-4">{String(inv.billingPeriodLabel)}</td>
                    <td className="py-3 pr-4 font-semibold">₹{(Number(inv.totalAmountMinor) / 100).toLocaleString('en-IN')}</td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-[#F2FAFD] px-2.5 py-1 text-xs font-semibold text-[#0878C9]">{String(inv.status)}</span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const w = window.open('', '_blank', 'width=800,height=650');
                          if (!w) return;
                          w.document.write(`<html><head><title>Invoice ${String(inv.invoiceNumber)}</title><style>body{font-family:system-ui,sans-serif;padding:36px;color:#123456;max-width:780px;margin:auto}header{display:flex;justify-content:space-between;border-bottom:3px solid #0878C9;padding-bottom:16px;margin-bottom:24px}h1{margin:0;color:#0878C9;font-size:24px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #D9E8EF;padding:10px;text-align:left;font-size:13px}th{background:#F2FAFD;color:#123456}.total{font-size:18px;font-weight:800;color:#0878C9;text-align:right;margin-top:16px}</style></head><body><header><div><h1>TANKERSEVA</h1><p style="margin:4px 0 0;font-size:12px;color:#64748B">Pani On Demand • Tax Invoice</p></div><div style="text-align:right;font-size:13px"><div><b>Invoice #:</b> ${String(inv.invoiceNumber)}</div><div><b>Status:</b> ${String(inv.status)}</div></div></header><p><b>Billed To:</b> ${String(inv.businessName)}</p><p><b>Billing Period:</b> ${String(inv.billingPeriodLabel)}</p><table><thead><tr><th>Description</th><th>Period</th><th>Amount</th></tr></thead><tbody><tr><td>Bulk Water Tanker Supply</td><td>${String(inv.billingPeriodLabel)}</td><td>₹${(Number(inv.totalAmountMinor) / 100).toLocaleString('en-IN')}</td></tr></tbody></table><div class="total">Total Payable: ₹${(Number(inv.totalAmountMinor) / 100).toLocaleString('en-IN')}</div><p style="margin-top:36px;font-size:11px;color:#64748B">This is a system-generated Tax Invoice from TankerSeva.</p><script>window.print();</script></body></html>`);
                          w.document.close();
                        }}
                        className="rounded-lg bg-[#0878C9] px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Invoice PDF
                      </button>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#64748B]">No B2B invoices generated yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedEnquiry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#123456]">
              Send Quotation — {String(selectedEnquiry.businessName)}
            </h3>
            <div className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#64748B]">Per Tanker Price (paise)</label>
                  <input
                    className="mt-1 w-full rounded-lg border border-[#D9E8EF] px-3 py-2"
                    value={quoteForm.perTankerPriceMinor}
                    onChange={(e) => setQuoteForm({ ...quoteForm, perTankerPriceMinor: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#64748B]">Monthly Estimate (paise)</label>
                  <input
                    className="mt-1 w-full rounded-lg border border-[#D9E8EF] px-3 py-2"
                    value={quoteForm.monthlyEstimateMinor}
                    onChange={(e) => setQuoteForm({ ...quoteForm, monthlyEstimateMinor: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#64748B]">Payment Terms</label>
                <input
                  className="mt-1 w-full rounded-lg border border-[#D9E8EF] px-3 py-2"
                  value={quoteForm.paymentTerms}
                  onChange={(e) => setQuoteForm({ ...quoteForm, paymentTerms: e.target.value })}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#64748B]">Service Level Terms</label>
                <input
                  className="mt-1 w-full rounded-lg border border-[#D9E8EF] px-3 py-2"
                  value={quoteForm.serviceLevelTerms}
                  onChange={(e) => setQuoteForm({ ...quoteForm, serviceLevelTerms: e.target.value })}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setSelectedEnquiry(null)}
                className="rounded-lg border border-[#D9E8EF] px-4 py-2 text-sm font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                disabled={sendQuoteMutation.isPending}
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
                  })
                }
                className="rounded-lg bg-[#009F9A] px-4 py-2 text-sm font-semibold text-white"
              >
                {sendQuoteMutation.isPending ? 'Sending...' : 'Send Quotation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
