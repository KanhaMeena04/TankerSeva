import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { AuditLogDTO, SupportTicketDTO, UserDTO } from '@tankerseva/shared-types';
import { DataTable } from '../components/DataTable';
import { adminApi } from '../services/api';

export function CustomersAdminPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-customers'],
    queryFn: () => adminApi.admin.listCustomers({ page: 1, limit: 100 }),
  });

  const blockMutation = useMutation({
    mutationFn: ({ userId, isBlocked }: { userId: string; isBlocked: boolean }) =>
      adminApi.admin.toggleCustomerBlock(userId, isBlocked),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
  });

  const columns: ColumnDef<UserDTO, unknown>[] = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'mobile', header: 'Mobile' },
    { accessorKey: 'email', header: 'Email' },
    {
      header: 'Status',
      cell: ({ row }) => (row.original.isBlocked ? 'Blocked' : 'Active'),
    },
    {
      header: 'Action',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() =>
            blockMutation.mutate({ userId: row.original.id, isBlocked: !row.original.isBlocked })
          }
          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
        >
          {row.original.isBlocked ? 'Unblock' : 'Block'}
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#123456]">Customer Management</h1>
      <DataTable columns={columns} data={data?.data.items ?? []} searchPlaceholder="Search customers..." />
    </div>
  );
}

export function SupportAdminPage() {
  const queryClient = useQueryClient();
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const { data } = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: () => adminApi.admin.listTickets(),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes: string }) =>
      adminApi.admin.resolveTicket(id, { status, resolutionNotes: notes }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-tickets'] }),
  });

  const columns: ColumnDef<SupportTicketDTO, unknown>[] = [
    { accessorKey: 'ticketCode', header: 'Ticket' },
    { accessorKey: 'category', header: 'Category' },
    {
      header: 'Issue & Reply',
      cell: ({ row }) => (
        <div className="space-y-1 max-w-md">
          <div className="font-semibold text-[#123456]">{row.original.subject}</div>
          <div className="text-xs text-slate-600">{row.original.description}</div>
          {row.original.resolutionNotes && (
            <div className="text-xs text-emerald-700 bg-emerald-50 rounded px-2 py-1">
              Admin Note: {row.original.resolutionNotes}
            </div>
          )}
        </div>
      ),
    },
    { accessorKey: 'status', header: 'Status' },
    {
      header: 'Respond & Update',
      cell: ({ row }) => {
        const tid = row.original.id || (row.original as unknown as { _id: string })._id;
        return row.original.status !== 'CLOSED' ? (
          <div className="flex flex-col gap-1.5">
            <input
              type="text"
              placeholder="Write reply / resolution..."
              value={replyText[tid] ?? ''}
              onChange={(e) => setReplyText((prev) => ({ ...prev, [tid]: e.target.value }))}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  resolveMutation.mutate({
                    id: tid,
                    status: 'IN_PROGRESS',
                    notes: replyText[tid] || 'Under review by support team',
                  })
                }
                className="rounded bg-[#0878C9] px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                Reply
              </button>
              <button
                type="button"
                onClick={() =>
                  resolveMutation.mutate({
                    id: tid,
                    status: 'RESOLVED',
                    notes: replyText[tid] || 'Resolved by Admin',
                  })
                }
                className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                Resolve
              </button>
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-500">Closed</span>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#123456]">Support Tickets</h1>
      <DataTable columns={columns} data={data?.data ?? []} searchPlaceholder="Search tickets..." />
    </div>
  );
}

export function AuditLogsPage() {
  const { data } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => adminApi.admin.listAuditLogs({ page: 1, limit: 100 }),
  });

  const columns: ColumnDef<AuditLogDTO, unknown>[] = [
    { accessorKey: 'action', header: 'Action' },
    { accessorKey: 'actorRole', header: 'Actor Role' },
    { accessorKey: 'resourceType', header: 'Resource' },
    { accessorKey: 'resourceId', header: 'Resource ID' },
    {
      header: 'Timestamp',
      cell: ({ row }) => new Date(row.original.createdAt).toLocaleString(),
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#123456]">Administrative Audit Logs</h1>
      <DataTable columns={columns} data={data?.data.items ?? []} searchPlaceholder="Filter logs..." />
    </div>
  );
}

export function SettingsAdminPage() {
  const { data, refetch } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.admin.getSettings(),
  });
  const [instantAdv, setInstantAdv] = useState('20');
  const [schedAdv, setSchedAdv] = useState('50');
  const [platformFeePct, setPlatformFeePct] = useState('5');
  const [commissionPct, setCommissionPct] = useState('10');
  const [taxPct, setTaxPct] = useState('18');
  const [timeoutSec, setTimeoutSec] = useState('120');
  const [visibilityMin, setVisibilityMin] = useState('120');
  const [autoApproveSuppliers, setAutoApproveSuppliers] = useState(false);
  const [instantWindowsText, setInstantWindowsText] = useState(
    'ASAP (Within 30 - 45 mins)\nDeliver within 1 Hour\nDeliver within 2 Hours\nDeliver before 4:00 PM Today\nDeliver before 7:00 PM Today\nDeliver before 10:00 PM Today'
  );
  const [peakHoursLabel, setPeakHoursLabel] = useState('Peak hours (7 AM – 10 AM & 6 PM – 9 PM)');
  const [peakHourDefaultChargeInr, setPeakHourDefaultChargeInr] = useState('0');
  const [supportPhone, setSupportPhone] = useState('+91 1800-102-8265');
  const [whatsappNumber, setWhatsappNumber] = useState('9118001028265');
  const [serviceHoursLabel, setServiceHoursLabel] = useState('Deliveries 6 AM – 11 PM, 7 days a week');

  // Dynamic Third-Party Integrations
  const [paymentProvider, setPaymentProvider] = useState('cashfree');
  const [cashfreeEnv, setCashfreeEnv] = useState('production');
  const [cashfreeAppId, setCashfreeAppId] = useState('');
  const [cashfreeSecretKey, setCashfreeSecretKey] = useState('');
  const [cashfreeWebhookSecret, setCashfreeWebhookSecret] = useState('');
  const [cashfreePayoutClientId, setCashfreePayoutClientId] = useState('');
  const [cashfreePayoutClientSecret, setCashfreePayoutClientSecret] = useState('');
  const [razorpayKeyId, setRazorpayKeyId] = useState('');
  const [razorpayKeySecret, setRazorpayKeySecret] = useState('');
  const [razorpayWebhookSecret, setRazorpayWebhookSecret] = useState('');

  const [brevoApiKey, setBrevoApiKey] = useState('');
  const [brevoSenderEmail, setBrevoSenderEmail] = useState('');
  const [brevoSenderName, setBrevoSenderName] = useState('TankerSeva');
  const [brevoSmsSender, setBrevoSmsSender] = useState('TankerSeva');

  const [firebaseProjectId, setFirebaseProjectId] = useState('');
  const [firebaseClientEmail, setFirebaseClientEmail] = useState('');
  const [firebasePrivateKey, setFirebasePrivateKey] = useState('');

  const [storageProvider, setStorageProvider] = useState('imagekit');
  const [imagekitId, setImagekitId] = useState('');
  const [imagekitUrlEndpoint, setImagekitUrlEndpoint] = useState('');
  const [imagekitPublicKey, setImagekitPublicKey] = useState('');
  const [imagekitPrivateKey, setImagekitPrivateKey] = useState('');

  const [googleMapsApiKey, setGoogleMapsApiKey] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.data) {
      const s = data.data as Record<string, unknown>;
      if (s.instantAdvancePercent !== undefined) setInstantAdv(String(s.instantAdvancePercent));
      if (s.scheduledAdvancePercent !== undefined) setSchedAdv(String(s.scheduledAdvancePercent));
      if (s.platformFeePercent !== undefined) setPlatformFeePct(String(s.platformFeePercent));
      if (s.supplierCommissionPercent !== undefined) setCommissionPct(String(s.supplierCommissionPercent));
      if (s.taxPercent !== undefined) setTaxPct(String(s.taxPercent));
      if (s.supplierResponseTimeoutSeconds !== undefined) setTimeoutSec(String(s.supplierResponseTimeoutSeconds));
      if (s.scheduledVisibilityMinutes !== undefined) setVisibilityMin(String(s.scheduledVisibilityMinutes));
      if (s.autoApproveSuppliers !== undefined || s.autoApproveNonDrinkingSuppliers !== undefined) {
        setAutoApproveSuppliers(Boolean(s.autoApproveSuppliers ?? s.autoApproveNonDrinkingSuppliers));
      }
      if (Array.isArray(s.instantDeliveryWindows) && s.instantDeliveryWindows.length > 0) {
        setInstantWindowsText(s.instantDeliveryWindows.map(String).join('\n'));
      }
      if (typeof s.peakHoursLabel === 'string') setPeakHoursLabel(s.peakHoursLabel);
      if (s.peakHourDefaultChargeMinor !== undefined) {
        setPeakHourDefaultChargeInr(String(Number(s.peakHourDefaultChargeMinor) / 100));
      }
      if (typeof s.supportPhone === 'string') setSupportPhone(s.supportPhone);
      if (typeof s.whatsappNumber === 'string') setWhatsappNumber(s.whatsappNumber);
      if (typeof s.serviceHoursLabel === 'string') setServiceHoursLabel(s.serviceHoursLabel);

      if (typeof s.paymentGatewayProvider === 'string') setPaymentProvider(s.paymentGatewayProvider);
      if (typeof s.cashfreeEnv === 'string') setCashfreeEnv(s.cashfreeEnv);
      if (typeof s.cashfreeAppId === 'string') setCashfreeAppId(s.cashfreeAppId);
      if (typeof s.cashfreePayoutClientId === 'string') setCashfreePayoutClientId(s.cashfreePayoutClientId);
      if (typeof s.razorpayKeyId === 'string') setRazorpayKeyId(s.razorpayKeyId);
      if (typeof s.brevoSenderEmail === 'string') setBrevoSenderEmail(s.brevoSenderEmail);
      if (typeof s.brevoSenderName === 'string') setBrevoSenderName(s.brevoSenderName);
      if (typeof s.brevoSmsSender === 'string') setBrevoSmsSender(s.brevoSmsSender);
      if (typeof s.firebaseProjectId === 'string') setFirebaseProjectId(s.firebaseProjectId);
      if (typeof s.firebaseClientEmail === 'string') setFirebaseClientEmail(s.firebaseClientEmail);
      if (typeof s.storageProvider === 'string') setStorageProvider(s.storageProvider);
      if (typeof s.imagekitId === 'string') setImagekitId(s.imagekitId);
      if (typeof s.imagekitUrlEndpoint === 'string') setImagekitUrlEndpoint(s.imagekitUrlEndpoint);
      if (typeof s.imagekitPublicKey === 'string') setImagekitPublicKey(s.imagekitPublicKey);
      if (typeof s.googleMapsApiKey === 'string') setGoogleMapsApiKey(s.googleMapsApiKey);
    }
  }, [data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.updateSettings({
        instantAdvancePercent: Number(instantAdv),
        scheduledAdvancePercent: Number(schedAdv),
        platformFeePercent: Number(platformFeePct),
        supplierCommissionPercent: Number(commissionPct),
        taxPercent: Number(taxPct),
        supplierResponseTimeoutSeconds: Number(timeoutSec),
        scheduledVisibilityMinutes: Number(visibilityMin),
        autoApproveSuppliers,
        instantDeliveryWindows: instantWindowsText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
        peakHoursLabel: peakHoursLabel.trim(),
        peakHourDefaultChargeMinor: Math.round(Number(peakHourDefaultChargeInr || 0) * 100),
        supportPhone: supportPhone.trim(),
        whatsappNumber: whatsappNumber.trim(),
        serviceHoursLabel: serviceHoursLabel.trim(),

        paymentGatewayProvider: paymentProvider,
        cashfreeEnv,
        cashfreeAppId: cashfreeAppId.trim(),
        ...(cashfreeSecretKey.trim() ? { cashfreeSecretKey: cashfreeSecretKey.trim() } : {}),
        ...(cashfreeWebhookSecret.trim() ? { cashfreeWebhookSecret: cashfreeWebhookSecret.trim() } : {}),
        cashfreePayoutClientId: cashfreePayoutClientId.trim(),
        ...(cashfreePayoutClientSecret.trim()
          ? { cashfreePayoutClientSecret: cashfreePayoutClientSecret.trim() }
          : {}),
        razorpayKeyId: razorpayKeyId.trim(),
        ...(razorpayKeySecret.trim() ? { razorpayKeySecret: razorpayKeySecret.trim() } : {}),
        ...(razorpayWebhookSecret.trim() ? { razorpayWebhookSecret: razorpayWebhookSecret.trim() } : {}),

        ...(brevoApiKey.trim() ? { brevoApiKey: brevoApiKey.trim() } : {}),
        brevoSenderEmail: brevoSenderEmail.trim(),
        brevoSenderName: brevoSenderName.trim(),
        brevoSmsSender: brevoSmsSender.trim(),

        firebaseProjectId: firebaseProjectId.trim(),
        firebaseClientEmail: firebaseClientEmail.trim(),
        ...(firebasePrivateKey.trim() ? { firebasePrivateKey: firebasePrivateKey.trim() } : {}),

        storageProvider,
        imagekitId: imagekitId.trim(),
        imagekitUrlEndpoint: imagekitUrlEndpoint.trim(),
        imagekitPublicKey: imagekitPublicKey.trim(),
        ...(imagekitPrivateKey.trim() ? { imagekitPrivateKey: imagekitPrivateKey.trim() } : {}),

        googleMapsApiKey: googleMapsApiKey.trim(),
      }),
    onSuccess: () => {
      setSaved(true);
      setCashfreeSecretKey('');
      setCashfreeWebhookSecret('');
      setCashfreePayoutClientSecret('');
      setRazorpayKeySecret('');
      setRazorpayWebhookSecret('');
      setBrevoApiKey('');
      setFirebasePrivateKey('');
      setImagekitPrivateKey('');
      void refetch();
    },
  });

  const masked = (data?.data ?? {}) as Record<string, unknown>;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h1 className="text-xl font-bold text-[#123456]">Global Platform Configuration (Live Business Rules)</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600">Default Instant Advance %</label>
            <input type="number" value={instantAdv} onChange={(e) => setInstantAdv(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Default Scheduled Advance %</label>
            <input type="number" value={schedAdv} onChange={(e) => setSchedAdv(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Default Platform Fee %</label>
            <input type="number" value={platformFeePct} onChange={(e) => setPlatformFeePct(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Default Supplier Commission %</label>
            <input type="number" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Default Tax (GST) %</label>
            <input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Supplier Offer Timeout (sec)</label>
            <input type="number" value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Scheduled Visibility (mins)</label>
            <input type="number" value={visibilityMin} onChange={(e) => setVisibilityMin(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex items-center gap-2 pt-5">
            <input
              id="auto-approve"
              type="checkbox"
              checked={autoApproveSuppliers}
              onChange={(e) => setAutoApproveSuppliers(e.target.checked)}
            />
            <label htmlFor="auto-approve" className="text-xs font-medium text-slate-700">
              Auto-approve verified suppliers
            </label>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Default Peak Hour Charge (₹)</label>
            <input type="number" value={peakHourDefaultChargeInr} onChange={(e) => setPeakHourDefaultChargeInr(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600">Peak Hours Window Label</label>
            <input value={peakHoursLabel} onChange={(e) => setPeakHoursLabel(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Support Phone</label>
            <input value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">WhatsApp Number (digits)</label>
            <input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600">Service Hours Banner Label</label>
            <input value={serviceHoursLabel} onChange={(e) => setServiceHoursLabel(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-medium text-slate-600">
              Instant Delivery Time Windows (one per line — synced live to Customer App &amp; Website)
            </label>
            <textarea
              rows={3}
              value={instantWindowsText}
              onChange={(e) => setInstantWindowsText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Third-Party APIs & Keys */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-lg font-bold text-[#123456]">
            Third-Party Integrations &amp; API Keys (Live Without Restart)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Secrets are AES-256-GCM encrypted in MongoDB and override <code>.env</code> immediately
            when saved. Leave any secret field blank to keep the currently saved key. (Note:
            <code> MONGODB_URI</code> remains in <code>.env</code> as the bootstrap database.)
          </p>
        </div>

        {/* Payment Gateway */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-[#0878C9]">
            Payment Gateway — Cashfree (Pay-In &amp; Payouts) / Razorpay
          </h3>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Active Provider</label>
              <select value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="cashfree">Cashfree</option>
                <option value="razorpay">Razorpay</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Cashfree Mode</label>
              <select value={cashfreeEnv} onChange={(e) => setCashfreeEnv(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="production">Production</option>
                <option value="sandbox">Sandbox</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Cashfree Pay-In App ID</label>
              <input value={cashfreeAppId} onChange={(e) => setCashfreeAppId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Cashfree Pay-In Secret Key</label>
              <input type="password" value={cashfreeSecretKey} onChange={(e) => setCashfreeSecretKey(e.target.value)} placeholder={String(masked.cashfreeSecretKeyMasked || 'cfsk_...')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Cashfree Payout Client ID</label>
              <input value={cashfreePayoutClientId} onChange={(e) => setCashfreePayoutClientId(e.target.value)} placeholder="Payout Client ID" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Cashfree Payout Client Secret</label>
              <input type="password" value={cashfreePayoutClientSecret} onChange={(e) => setCashfreePayoutClientSecret(e.target.value)} placeholder={String(masked.cashfreePayoutClientSecretMasked || 'Payout Secret')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Razorpay Key ID (Fallback)</label>
              <input value={razorpayKeyId} onChange={(e) => setRazorpayKeyId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Razorpay Key Secret</label>
              <input type="password" value={razorpayKeySecret} onChange={(e) => setRazorpayKeySecret(e.target.value)} placeholder={String(masked.razorpayKeySecretMasked || 'Enter new secret')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {/* Brevo SMS & Email */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-[#0878C9]">Brevo (SMS OTP &amp; Security Emails)</h3>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Brevo API Key</label>
              <input type="password" value={brevoApiKey} onChange={(e) => setBrevoApiKey(e.target.value)} placeholder={String(masked.brevoApiKeyMasked || 'xkeysib-...')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Sender Email</label>
              <input type="email" value={brevoSenderEmail} onChange={(e) => setBrevoSenderEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Sender Name</label>
              <input value={brevoSenderName} onChange={(e) => setBrevoSenderName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">SMS Sender ID</label>
              <input value={brevoSmsSender} onChange={(e) => setBrevoSmsSender(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {/* Firebase Admin */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-[#0878C9]">Firebase Admin (FCM Push &amp; Auth)</h3>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Project ID</label>
              <input value={firebaseProjectId} onChange={(e) => setFirebaseProjectId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Client Email</label>
              <input value={firebaseClientEmail} onChange={(e) => setFirebaseClientEmail(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Private Key</label>
              <input type="password" value={firebasePrivateKey} onChange={(e) => setFirebasePrivateKey(e.target.value)} placeholder={String(masked.firebasePrivateKeyMasked || '-----BEGIN PRIVATE KEY-----...')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        {/* ImageKit & Google Maps */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-[#0878C9]">ImageKit.io Storage &amp; Google Maps</h3>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Storage Provider</label>
              <select value={storageProvider} onChange={(e) => setStorageProvider(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="imagekit">ImageKit.io</option>
                <option value="local">Local Disk</option>
                <option value="s3">AWS S3</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">ImageKit ID</label>
              <input value={imagekitId} onChange={(e) => setImagekitId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">ImageKit URL Endpoint</label>
              <input value={imagekitUrlEndpoint} onChange={(e) => setImagekitUrlEndpoint(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">ImageKit Public Key</label>
              <input value={imagekitPublicKey} onChange={(e) => setImagekitPublicKey(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">ImageKit Private Key</label>
              <input type="password" value={imagekitPrivateKey} onChange={(e) => setImagekitPrivateKey(e.target.value)} placeholder={String(masked.imagekitPrivateKeyMasked || 'private_...')} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Google Maps API Key</label>
              <input value={googleMapsApiKey} onChange={(e) => setGoogleMapsApiKey(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2">
          <button
            type="button"
            disabled={updateMutation.isPending}
            onClick={() => {
              setSaved(false);
              updateMutation.mutate();
            }}
            className="rounded-xl bg-brand-primary px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#024738]"
          >
            {updateMutation.isPending ? 'Saving...' : 'Save All Settings & API Keys'}
          </button>
          {saved && (
            <p className="text-xs font-semibold text-emerald-700">
              All business rules &amp; integration keys saved dynamically to MongoDB and live now.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
