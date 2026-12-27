import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Activity,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  FileText,
  Headphones,
  Layers,
  RefreshCw,
  Reply,
  Settings,
  ShieldAlert,
  Ticket,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { AuditLogDTO, SupportTicketDTO, UserDTO } from '@tankerseva/shared-types';
import { PageHeader, StatCard, StatusPill, type PillTone } from '../components/AdminUi';
import { DataTable } from '../components/DataTable';
import { adminApi, adminHttpClient } from '../services/api';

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
      cell: ({ row }) => (
        <StatusPill
          label={row.original.isBlocked ? 'Blocked' : 'Active'}
          tone={row.original.isBlocked ? 'rose' : 'green'}
        />
      ),
    },
    {
      header: 'Action',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() =>
            blockMutation.mutate({ userId: row.original.id, isBlocked: !row.original.isBlocked })
          }
          className="rounded-lg border border-[#DCE6E2] px-3 py-1 text-xs font-semibold hover:bg-slate-50"
        >
          {row.original.isBlocked ? 'Unblock' : 'Block'}
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customer Management"
        subtitle="View and manage registered customer accounts."
        icon={Users}
        breadcrumb="Customers"
      />
      <DataTable
        columns={columns}
        data={data?.data.items ?? []}
        searchPlaceholder="Search customers..."
      />
    </div>
  );
}

function ticketTone(status: string): PillTone {
  const s = status.toUpperCase();
  if (s === 'OPEN') return 'green';
  if (s === 'IN_PROGRESS') return 'amber';
  if (s === 'RESOLVED') return 'purple';
  if (s === 'CLOSED') return 'rose';
  return 'slate';
}

export function SupportAdminPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [activeTicket, setActiveTicket] = useState<SupportTicketDTO | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-tickets'],
    queryFn: () => adminApi.admin.listTickets(),
    refetchInterval: 3500,
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes: string }) =>
      adminApi.admin.resolveTicket(id, { status, resolutionNotes: notes }),
    onSuccess: () => {
      setActiveTicket(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
    },
  });

  const sendChatMutation = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      adminHttpClient.post<SupportTicketDTO>(`/engagement/support/tickets/${id}/messages`, { text }),
    onSuccess: (res, vars) => {
      setReplyText((prev) => ({ ...prev, [vars.id]: '' }));
      if (res?.data) {
        setActiveTicket(res.data);
      }
      void queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
    },
  });

  const tickets = data?.data ?? [];
  const openCount = tickets.filter((t) => t.status === 'OPEN').length;
  const inProgCount = tickets.filter((t) => t.status === 'IN_PROGRESS').length;
  const resolvedCount = tickets.filter((t) => t.status === 'RESOLVED').length;
  const closedCount = tickets.filter((t) => t.status === 'CLOSED').length;

  const filtered = tickets.filter((t) => (!statusFilter ? true : t.status === statusFilter));

  const columns: ColumnDef<SupportTicketDTO, unknown>[] = [
    {
      accessorKey: 'ticketCode',
      header: 'Ticket ID',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-2 font-mono text-xs font-bold text-[#0F172A]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#059669]">
            <Ticket className="h-3.5 w-3.5" />
          </span>
          {row.original.ticketCode}
        </span>
      ),
    },
    {
      accessorKey: 'category',
      header: 'Category',
      cell: ({ row }) => (
        <StatusPill label={row.original.category} tone="blue" dot={false} />
      ),
    },
    {
      header: 'Issue & Reply',
      cell: ({ row }) => (
        <div className="max-w-sm space-y-0.5 whitespace-normal">
          <div className="font-bold text-[#0F172A]">{row.original.subject}</div>
          <div className="line-clamp-2 text-[11px] text-slate-500">{row.original.description}</div>
          {row.original.resolutionNotes && (
            <div className="mt-1 rounded-lg bg-[#EAFBF1] px-2 py-0.5 text-[11px] font-medium text-[#065F46]">
              Reply: {row.original.resolutionNotes}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Requested By',
      cell: () => (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <User className="h-3.5 w-3.5 text-slate-400" />
          Customer
        </span>
      ),
    },
    {
      header: 'Created On',
      cell: ({ row }) => {
        const dt = (row.original as unknown as { createdAt?: string }).createdAt;
        return dt ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {new Date(dt).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        ) : (
          '—'
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.status.replace(/_/g, ' ')}
          tone={ticketTone(row.original.status)}
        />
      ),
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTicket(row.original)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eye className="h-3 w-3" /> View
          </button>
          {row.original.status !== 'CLOSED' && (
            <button
              type="button"
              onClick={() => setActiveTicket(row.original)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#064E3B] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#053E2F]"
            >
              <Reply className="h-3 w-3" /> Reply
            </button>
          )}
        </div>
      ),
    },
  ];

  const activeTid = activeTicket
    ? activeTicket.id || (activeTicket as unknown as { _id: string })._id
    : '';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Support Tickets"
        subtitle="Manage customer and supplier support requests, issues and resolutions."
        icon={Headphones}
        breadcrumb="Support Tickets"
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total Tickets" value={tickets.length} tone="green" icon={Ticket} compact />
        <StatCard label="Open" value={openCount} tone="blue" icon={Briefcase} compact />
        <StatCard label="In Progress" value={inProgCount} tone="amber" icon={RefreshCw} compact />
        <StatCard label="Resolved" value={resolvedCount} tone="purple" icon={CheckCircle2} compact />
        <StatCard label="Closed" value={closedCount} tone="rose" icon={XCircle} compact />
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: `All Tickets (${tickets.length})`, icon: Ticket },
          { key: 'OPEN', label: `Open (${openCount})`, icon: Clock },
          { key: 'IN_PROGRESS', label: `In Progress (${inProgCount})`, icon: RefreshCw },
          { key: 'RESOLVED', label: `Resolved (${resolvedCount})`, icon: CheckCircle2 },
          { key: 'CLOSED', label: `Closed (${closedCount})`, icon: XCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = statusFilter === tab.key;
          return (
            <button
              key={tab.key || 'all'}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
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

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search by ticket ID, subject or message..."
        recordLabel="tickets"
      />

      {activeTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE6E2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#EEF3F0] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#059669]">
                    {activeTicket.ticketCode}
                  </span>
                  <StatusPill
                    label={activeTicket.status}
                    tone={ticketTone(activeTicket.status)}
                  />
                </div>
                <h3 className="mt-1 text-base font-extrabold text-[#0F172A]">
                  {activeTicket.subject}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTicket(null)}
                className="rounded-lg bg-slate-100 p-1 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 rounded-xl bg-[#F4F8F6] p-3 text-xs leading-relaxed text-slate-700">
              {activeTicket.description}
            </p>

            {/* Live Support Chat Thread */}
            {Array.isArray((activeTicket as unknown as { messages?: Array<{ senderRole: string; senderName: string; text: string; createdAt?: string }> }).messages) &&
              (activeTicket as unknown as { messages: Array<{ senderRole: string; senderName: string; text: string; createdAt?: string }> }).messages.length > 0 && (
                <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-[#E2EAE6] bg-[#F8FAFC] p-3">
                  {(activeTicket as unknown as { messages: Array<{ senderRole: string; senderName: string; text: string; createdAt?: string }> }).messages.map((m, idx) => {
                    const isCustomerSide =
                      m.senderRole === 'CUSTOMER' ||
                      m.senderRole === 'SUPPLIER_OWNER' ||
                      m.senderRole === 'DRIVER';
                    return (
                      <div
                        key={idx}
                        className={`flex flex-col ${isCustomerSide ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                            isCustomerSide
                              ? 'border border-[#DCE6E2] bg-white text-slate-800'
                              : 'bg-[#064E3B] text-white'
                          }`}
                        >
                          <div className="mb-0.5 text-[10px] font-bold opacity-75">
                            {m.senderName} ({m.senderRole})
                          </div>
                          <div>{m.text}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            {activeTicket.resolutionNotes && (
              <div className="mt-3 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] p-3 text-xs text-[#065F46]">
                <strong>Previous Note:</strong> {activeTicket.resolutionNotes}
              </div>
            )}

            {activeTicket.status !== 'CLOSED' && (
              <div className="mt-4 space-y-3">
                <textarea
                  rows={2}
                  placeholder="Write live chat reply or resolution notes..."
                  value={replyText[activeTid] ?? ''}
                  onChange={(e) =>
                    setReplyText((prev) => ({ ...prev, [activeTid]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#DCE6E2] p-3 text-xs outline-none"
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={sendChatMutation.isPending || !(replyText[activeTid] ?? '').trim()}
                    onClick={() =>
                      sendChatMutation.mutate({
                        id: activeTid,
                        text: (replyText[activeTid] ?? '').trim(),
                      })
                    }
                    className="rounded-xl bg-[#123456] px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {sendChatMutation.isPending ? 'Sending...' : 'Send Live Chat Reply'}
                  </button>
                  <button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        id: activeTid,
                        status: 'IN_PROGRESS',
                        notes: replyText[activeTid] || 'Under review by support team',
                      })
                    }
                    className="rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        id: activeTid,
                        status: 'RESOLVED',
                        notes: replyText[activeTid] || 'Resolved by Admin',
                      })
                    }
                    className="rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
                  >
                    Mark Resolved
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AuditLogsPage() {
  const [roleFilter, setRoleFilter] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogDTO | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => adminApi.admin.listAuditLogs({ page: 1, limit: 100 }),
  });

  const logs = data?.data.items ?? [];
  const uniqueActors = new Set(logs.map((l) => l.actorRole)).size;
  const uniqueResources = new Set(logs.map((l) => l.resourceType)).size;
  const todayStr = new Date().toDateString();
  const todayCount = logs.filter((l) => new Date(l.createdAt).toDateString() === todayStr).length;
  const criticalCount = logs.filter((l) =>
    /DELETE|SUSPEND|REJECT|BLOCK|CANCEL/i.test(l.action)
  ).length;

  const filtered = logs.filter((l) => (!roleFilter ? true : l.actorRole === roleFilter));

  const columns: ColumnDef<AuditLogDTO, unknown>[] = [
    {
      header: '#',
      cell: ({ row }) => <span className="font-semibold text-slate-400">{row.index + 1}</span>,
    },
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ row }) => {
        const isCreate = /CREATE|APPROVE|ADD/i.test(row.original.action);
        const isCritical = /DELETE|REJECT|SUSPEND|BLOCK/i.test(row.original.action);
        const tone = isCritical
          ? 'bg-[#FEE2E2] text-[#DC2626]'
          : isCreate
            ? 'bg-[#DCFCE7] text-[#15803D]'
            : 'bg-[#DBEAFE] text-[#1D4ED8]';
        return (
          <div className="flex items-center gap-2">
            <span className={`flex h-6 w-6 items-center justify-center rounded-full ${tone}`}>
              <Activity className="h-3.5 w-3.5" />
            </span>
            <span className="font-mono text-xs font-bold text-[#0F172A]">
              {row.original.action}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: 'actorRole',
      header: 'Actor Role',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.actorRole.replace(/_/g, ' ')}
          tone={row.original.actorRole.includes('ADMIN') ? 'purple' : 'blue'}
          dot={false}
        />
      ),
    },
    {
      accessorKey: 'resourceType',
      header: 'Resource',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <FileText className="h-3.5 w-3.5 text-slate-400" />
          {row.original.resourceType}
        </span>
      ),
    },
    {
      accessorKey: 'resourceId',
      header: 'Resource ID',
      cell: ({ row }) => (
        <span className="rounded-lg bg-[#F1F5F3] px-2 py-0.5 font-mono text-[11px] text-slate-600">
          {row.original.resourceId}
        </span>
      ),
    },
    {
      header: 'Timestamp',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          {new Date(row.original.createdAt).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      ),
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setSelectedLog(row.original)}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Eye className="h-3 w-3" /> View
        </button>
      ),
    },
  ];

  const uniqueRolesList = Array.from(new Set(logs.map((l) => l.actorRole)));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Logs"
        subtitle="Track all administrative actions, changes and system activities with detailed logs."
        icon={ClipboardList}
        breadcrumb="Audit Logs"
      />

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total Logs" value={logs.length} tone="green" icon={Layers} compact />
        <StatCard label="Unique Roles" value={uniqueActors} tone="blue" icon={User} compact />
        <StatCard
          label="Resources"
          value={uniqueResources}
          tone="amber"
          icon={Settings}
          compact
        />
        <StatCard
          label="Today's Logs"
          value={todayCount}
          tone="purple"
          icon={Calendar}
          compact
        />
        <StatCard
          label="Critical Actions"
          value={criticalCount}
          tone="rose"
          icon={ShieldAlert}
          compact
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Filter logs by action, resource, actor or resource ID..."
        recordLabel="logs"
        toolbar={
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="">All Actor Roles</option>
            {uniqueRolesList.map((r) => (
              <option key={r} value={r}>
                {r.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        }
      />

      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE6E2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#EEF3F0] pb-3">
              <div>
                <h3 className="font-mono text-sm font-extrabold text-[#0F172A]">
                  {selectedLog.action}
                </h3>
                <p className="text-xs text-slate-500">
                  {new Date(selectedLog.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded-lg bg-slate-100 p-1 text-slate-500 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between rounded-lg bg-[#F4F8F6] px-3 py-2">
                <span className="font-semibold text-slate-500">Actor Role</span>
                <span className="font-bold text-[#0F172A]">{selectedLog.actorRole}</span>
              </div>
              <div className="flex justify-between rounded-lg bg-[#F4F8F6] px-3 py-2">
                <span className="font-semibold text-slate-500">Resource</span>
                <span className="font-bold text-[#0F172A]">{selectedLog.resourceType}</span>
              </div>
              <div className="flex justify-between rounded-lg bg-[#F4F8F6] px-3 py-2">
                <span className="font-semibold text-slate-500">Resource ID</span>
                <span className="font-mono text-[#0F172A]">{selectedLog.resourceId}</span>
              </div>
              <pre className="max-h-56 overflow-auto rounded-xl bg-[#02261C] p-3 font-mono text-[11px] text-emerald-100">
                {JSON.stringify(selectedLog, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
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

  // Dynamic A4 Tax Invoice Template
  const [invoiceCompanyName, setInvoiceCompanyName] = useState('TankerSeva Water Supply Pvt. Ltd.');
  const [invoiceTagline, setInvoiceTagline] = useState('Verified Water Tanker Marketplace');
  const [invoiceGstin, setInvoiceGstin] = useState('');
  const [invoicePan, setInvoicePan] = useState('');
  const [invoiceSupportEmail, setInvoiceSupportEmail] = useState('support@tankerseva.in');
  const [invoiceSupportPhone, setInvoiceSupportPhone] = useState('+91 1800-120-8265');
  const [invoiceWebsite, setInvoiceWebsite] = useState('tankerseva.com');
  const [invoiceAddress, setInvoiceAddress] = useState('Indore, Madhya Pradesh, India');
  const [invoicePrefix, setInvoicePrefix] = useState('INV-');
  const [invoiceSignatoryLabel, setInvoiceSignatoryLabel] = useState('for TankerSeva');
  const [invoiceQrUrl, setInvoiceQrUrl] = useState(
    'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.customer'
  );
  const [invoiceShowQr, setInvoiceShowQr] = useState(true);
  const [invoiceDeclaration, setInvoiceDeclaration] = useState(
    'We declare that this invoice shows the actual price of the water tanker services described and that all particulars are true and correct. Water delivery is verified via customer Gate PIN.'
  );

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
  const [agreementTitle, setAgreementTitle] = useState('TankerSeva Partner Agreement');
  const [agreementSubtitle, setAgreementSubtitle] = useState(
    'B2B / Scheduled Water Tanker Supply Contract'
  );
  const [agreementClause1, setAgreementClause1] = useState(
    'Supplier guarantees clean, uncontaminated water matching the booked tanker capacity on every trip.'
  );
  const [agreementClause2, setAgreementClause2] = useState(
    'Tanker must arrive within the assigned slot with live GPS tracking enabled and Gate PIN verification at delivery.'
  );
  const [agreementClause3, setAgreementClause3] = useState(
    'Payouts are settled as per TankerSeva B2B settlement cycles to the partner verified bank account after delivery confirmation.'
  );
  const [agreementClause4, setAgreementClause4] = useState(
    'Repeated delays, unapproved cancellations, or quality disputes may result in bid cancellation or penalty under Admin review.'
  );
  const [agreementHindiNote, setAgreementHindiNote] = useState(
    'बोली (Bid) लगाने से पहले इस एग्रीमेंट की सभी शर्तों (समय पर डिलीवरी, सही पानी की गुणवत्ता, और गेट पिन वेरिफिकेशन) को पढ़ना और सहमत होना अनिवार्य है।'
  );
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.data) {
      const s = data.data as Record<string, unknown>;
      if (s.instantAdvancePercent !== undefined) setInstantAdv(String(s.instantAdvancePercent));
      if (s.scheduledAdvancePercent !== undefined) setSchedAdv(String(s.scheduledAdvancePercent));
      if (s.platformFeePercent !== undefined) setPlatformFeePct(String(s.platformFeePercent));
      if (s.supplierCommissionPercent !== undefined)
        setCommissionPct(String(s.supplierCommissionPercent));
      if (s.taxPercent !== undefined) setTaxPct(String(s.taxPercent));
      if (s.supplierResponseTimeoutSeconds !== undefined)
        setTimeoutSec(String(s.supplierResponseTimeoutSeconds));
      if (s.scheduledVisibilityMinutes !== undefined)
        setVisibilityMin(String(s.scheduledVisibilityMinutes));
      if (s.autoApproveSuppliers !== undefined || s.autoApproveNonDrinkingSuppliers !== undefined) {
        setAutoApproveSuppliers(
          Boolean(s.autoApproveSuppliers ?? s.autoApproveNonDrinkingSuppliers)
        );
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

      if (typeof s.invoiceCompanyName === 'string') setInvoiceCompanyName(s.invoiceCompanyName);
      if (typeof s.invoiceTagline === 'string') setInvoiceTagline(s.invoiceTagline);
      if (typeof s.invoiceGstin === 'string') setInvoiceGstin(s.invoiceGstin);
      if (typeof s.invoicePan === 'string') setInvoicePan(s.invoicePan);
      if (typeof s.invoiceSupportEmail === 'string') setInvoiceSupportEmail(s.invoiceSupportEmail);
      if (typeof s.agreementTitle === 'string') setAgreementTitle(s.agreementTitle);
      if (typeof s.agreementSubtitle === 'string') setAgreementSubtitle(s.agreementSubtitle);
      if (typeof s.agreementClause1 === 'string') setAgreementClause1(s.agreementClause1);
      if (typeof s.agreementClause2 === 'string') setAgreementClause2(s.agreementClause2);
      if (typeof s.agreementClause3 === 'string') setAgreementClause3(s.agreementClause3);
      if (typeof s.agreementClause4 === 'string') setAgreementClause4(s.agreementClause4);
      if (typeof s.agreementHindiNote === 'string') setAgreementHindiNote(s.agreementHindiNote);
      if (typeof s.invoiceSupportPhone === 'string') setInvoiceSupportPhone(s.invoiceSupportPhone);
      if (typeof s.invoiceWebsite === 'string') setInvoiceWebsite(s.invoiceWebsite);
      if (typeof s.invoiceAddress === 'string') setInvoiceAddress(s.invoiceAddress);
      if (typeof s.invoicePrefix === 'string') setInvoicePrefix(s.invoicePrefix);
      if (typeof s.invoiceSignatoryLabel === 'string') setInvoiceSignatoryLabel(s.invoiceSignatoryLabel);
      if (typeof s.invoiceQrUrl === 'string') setInvoiceQrUrl(s.invoiceQrUrl);
      if (typeof s.invoiceShowQr === 'boolean') setInvoiceShowQr(s.invoiceShowQr);
      if (typeof s.invoiceDeclaration === 'string') setInvoiceDeclaration(s.invoiceDeclaration);

      if (typeof s.paymentGatewayProvider === 'string')
        setPaymentProvider(s.paymentGatewayProvider);
      if (typeof s.cashfreeEnv === 'string') setCashfreeEnv(s.cashfreeEnv);
      if (typeof s.cashfreeAppId === 'string') setCashfreeAppId(s.cashfreeAppId);
      if (typeof s.cashfreePayoutClientId === 'string')
        setCashfreePayoutClientId(s.cashfreePayoutClientId);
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

        invoiceCompanyName: invoiceCompanyName.trim(),
        invoiceTagline: invoiceTagline.trim(),
        invoiceGstin: invoiceGstin.trim(),
        invoicePan: invoicePan.trim(),
        invoiceSupportEmail: invoiceSupportEmail.trim(),
        invoiceSupportPhone: invoiceSupportPhone.trim(),
        invoiceWebsite: invoiceWebsite.trim(),
        invoiceAddress: invoiceAddress.trim(),
        invoicePrefix: invoicePrefix.trim(),
        invoiceSignatoryLabel: invoiceSignatoryLabel.trim(),
        invoiceQrUrl: invoiceQrUrl.trim(),
        invoiceShowQr,
        invoiceDeclaration: invoiceDeclaration.trim(),

        agreementTitle: agreementTitle.trim(),
        agreementSubtitle: agreementSubtitle.trim(),
        agreementClause1: agreementClause1.trim(),
        agreementClause2: agreementClause2.trim(),
        agreementClause3: agreementClause3.trim(),
        agreementClause4: agreementClause4.trim(),
        agreementHindiNote: agreementHindiNote.trim(),

        paymentGatewayProvider: paymentProvider,
        cashfreeEnv,
        cashfreeAppId: cashfreeAppId.trim(),
        ...(cashfreeSecretKey.trim() ? { cashfreeSecretKey: cashfreeSecretKey.trim() } : {}),
        ...(cashfreeWebhookSecret.trim()
          ? { cashfreeWebhookSecret: cashfreeWebhookSecret.trim() }
          : {}),
        cashfreePayoutClientId: cashfreePayoutClientId.trim(),
        ...(cashfreePayoutClientSecret.trim()
          ? { cashfreePayoutClientSecret: cashfreePayoutClientSecret.trim() }
          : {}),
        razorpayKeyId: razorpayKeyId.trim(),
        ...(razorpayKeySecret.trim() ? { razorpayKeySecret: razorpayKeySecret.trim() } : {}),
        ...(razorpayWebhookSecret.trim()
          ? { razorpayWebhookSecret: razorpayWebhookSecret.trim() }
          : {}),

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
    <div className="max-w-6xl space-y-5">
      <PageHeader
        title="System Settings"
        subtitle="Configure live business rules, payment gateways, SMS/email and cloud integrations."
        icon={Settings}
        breadcrumb="System Settings"
      />

      <div className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card">
        <h2 className="text-base font-extrabold text-[#0F172A]">
          Global Platform Configuration (Live Business Rules)
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-xs font-semibold text-slate-600">Default Instant Advance %</label>
            <input type="number" value={instantAdv} onChange={(e) => setInstantAdv(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Default Scheduled Advance %</label>
            <input type="number" value={schedAdv} onChange={(e) => setSchedAdv(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Default Platform Fee %</label>
            <input type="number" value={platformFeePct} onChange={(e) => setPlatformFeePct(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Default Supplier Commission %</label>
            <input type="number" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Default Tax (GST) %</label>
            <input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Supplier Offer Timeout (sec)</label>
            <input type="number" value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Scheduled Visibility (mins)</label>
            <input type="number" value={visibilityMin} onChange={(e) => setVisibilityMin(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="flex items-center gap-2 pt-5">
            <input
              id="auto-approve"
              type="checkbox"
              checked={autoApproveSuppliers}
              onChange={(e) => setAutoApproveSuppliers(e.target.checked)}
              className="accent-[#064E3B]"
            />
            <label htmlFor="auto-approve" className="text-xs font-semibold text-slate-700">
              Auto-approve verified suppliers
            </label>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Default Peak Hour Charge (₹)</label>
            <input type="number" value={peakHourDefaultChargeInr} onChange={(e) => setPeakHourDefaultChargeInr(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="lg:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Peak Hours Window Label</label>
            <input value={peakHoursLabel} onChange={(e) => setPeakHoursLabel(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Support Phone</label>
            <input value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">WhatsApp Number (digits)</label>
            <input value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="lg:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Service Hours Banner Label</label>
            <input value={serviceHoursLabel} onChange={(e) => setServiceHoursLabel(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="text-xs font-semibold text-slate-600">
              Instant Delivery Time Windows (one per line — synced live to Customer App &amp; Website)
            </label>
            <textarea
              rows={3}
              value={instantWindowsText}
              onChange={(e) => setInstantWindowsText(e.target.value)}
              className="mt-1 w-full rounded-xl px-3 py-2 font-mono text-xs"
            />
          </div>
        </div>
      </div>

      {/* Dynamic Tax Invoice Template & Branding */}
      <div className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card">
        <div>
          <h2 className="text-base font-extrabold text-[#0F172A]">
            Dynamic A4 Tax Invoice Template &amp; Branding
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            All customer booking invoices &amp; downloadable PDFs automatically use these live details.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="text-xs font-semibold text-slate-600">Company / Legal Name</label>
            <input value={invoiceCompanyName} onChange={(e) => setInvoiceCompanyName(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Tagline / Subtitle</label>
            <input value={invoiceTagline} onChange={(e) => setInvoiceTagline(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">GSTIN (Optional)</label>
            <input value={invoiceGstin} onChange={(e) => setInvoiceGstin(e.target.value)} placeholder="e.g. 23AABCT1234A1Z5" className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">PAN (Optional)</label>
            <input value={invoicePan} onChange={(e) => setInvoicePan(e.target.value)} placeholder="e.g. AABCT1234A" className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Support Email</label>
            <input value={invoiceSupportEmail} onChange={(e) => setInvoiceSupportEmail(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Helpline Phone</label>
            <input value={invoiceSupportPhone} onChange={(e) => setInvoiceSupportPhone(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Website</label>
            <input value={invoiceWebsite} onChange={(e) => setInvoiceWebsite(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Invoice Prefix</label>
            <input value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="lg:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Registered Office Address</label>
            <input value={invoiceAddress} onChange={(e) => setInvoiceAddress(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Signatory Label</label>
            <input value={invoiceSignatoryLabel} onChange={(e) => setInvoiceSignatoryLabel(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input type="checkbox" checked={invoiceShowQr} onChange={(e) => setInvoiceShowQr(e.target.checked)} />
              Show Play Store QR on Invoice
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="text-xs font-semibold text-slate-600">QR Target URL (Play Store Link)</label>
            <input value={invoiceQrUrl} onChange={(e) => setInvoiceQrUrl(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="text-xs font-semibold text-slate-600">Declaration / Terms Text</label>
            <textarea rows={2} value={invoiceDeclaration} onChange={(e) => setInvoiceDeclaration(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
        </div>
      </div>

      {/* Dynamic B2B / Bid Supply Agreement Template */}
      <div className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card">
        <div>
          <h2 className="text-base font-extrabold text-[#0F172A]">
            Dynamic B2B &amp; Bid Supply Agreement Template
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            All B2B contract &amp; bid agreement PDFs in the Supplier App render these live terms alongside each bid&apos;s details.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-600">Agreement Title</label>
            <input value={agreementTitle} onChange={(e) => setAgreementTitle(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">Agreement Subtitle</label>
            <input value={agreementSubtitle} onChange={(e) => setAgreementSubtitle(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Clause 2.1 (Water Quality &amp; Quantity)</label>
            <textarea rows={2} value={agreementClause1} onChange={(e) => setAgreementClause1(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Clause 2.2 (Punctuality &amp; GPS Tracking)</label>
            <textarea rows={2} value={agreementClause2} onChange={(e) => setAgreementClause2(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Clause 2.3 (Payment &amp; Settlement)</label>
            <textarea rows={2} value={agreementClause3} onChange={(e) => setAgreementClause3(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Clause 2.4 (Compliance &amp; Penalty)</label>
            <textarea rows={2} value={agreementClause4} onChange={(e) => setAgreementClause4(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600">Hindi Terms Note</label>
            <textarea rows={2} value={agreementHindiNote} onChange={(e) => setAgreementHindiNote(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
          </div>
        </div>
      </div>

      {/* Third-Party APIs */}
      <div className="space-y-5 rounded-2xl border border-[#E2EAE6] bg-white p-6 shadow-card">
        <div>
          <h2 className="text-base font-extrabold text-[#0F172A]">
            Third-Party Integrations &amp; API Keys (Live Without Restart)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Secrets are AES-256-GCM encrypted in MongoDB and override <code>.env</code> immediately
            when saved. Leave any secret field blank to keep the currently saved key.
          </p>
        </div>

        <div className="border-t border-[#EEF3F0] pt-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#059669]">
            Payment Gateway — Cashfree / Razorpay
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs font-semibold text-slate-600">Active Provider</label>
              <select value={paymentProvider} onChange={(e) => setPaymentProvider(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs">
                <option value="cashfree">Cashfree</option>
                <option value="razorpay">Razorpay</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Cashfree Mode</label>
              <select value={cashfreeEnv} onChange={(e) => setCashfreeEnv(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs">
                <option value="production">Production</option>
                <option value="sandbox">Sandbox</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Cashfree Pay-In App ID</label>
              <input value={cashfreeAppId} onChange={(e) => setCashfreeAppId(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Cashfree Pay-In Secret Key</label>
              <input type="password" value={cashfreeSecretKey} onChange={(e) => setCashfreeSecretKey(e.target.value)} placeholder={String(masked.cashfreeSecretKeyMasked || 'cfsk_...')} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Cashfree Payout Client ID</label>
              <input value={cashfreePayoutClientId} onChange={(e) => setCashfreePayoutClientId(e.target.value)} placeholder="Payout Client ID" className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Cashfree Payout Client Secret</label>
              <input type="password" value={cashfreePayoutClientSecret} onChange={(e) => setCashfreePayoutClientSecret(e.target.value)} placeholder={String(masked.cashfreePayoutClientSecretMasked || 'Payout Secret')} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Razorpay Key ID (Fallback)</label>
              <input value={razorpayKeyId} onChange={(e) => setRazorpayKeyId(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Razorpay Key Secret</label>
              <input type="password" value={razorpayKeySecret} onChange={(e) => setRazorpayKeySecret(e.target.value)} placeholder={String(masked.razorpayKeySecretMasked || 'Enter new secret')} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
          </div>
        </div>

        <div className="border-t border-[#EEF3F0] pt-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#059669]">
            Brevo (SMS OTP &amp; Security Emails)
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-xs font-semibold text-slate-600">Brevo API Key</label>
              <input type="password" value={brevoApiKey} onChange={(e) => setBrevoApiKey(e.target.value)} placeholder={String(masked.brevoApiKeyMasked || 'xkeysib-...')} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Sender Email</label>
              <input type="email" value={brevoSenderEmail} onChange={(e) => setBrevoSenderEmail(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Sender Name</label>
              <input value={brevoSenderName} onChange={(e) => setBrevoSenderName(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">SMS Sender ID</label>
              <input value={brevoSmsSender} onChange={(e) => setBrevoSmsSender(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
          </div>
        </div>

        <div className="border-t border-[#EEF3F0] pt-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#059669]">
            Firebase Admin (FCM Push &amp; Auth)
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Project ID</label>
              <input value={firebaseProjectId} onChange={(e) => setFirebaseProjectId(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Client Email</label>
              <input value={firebaseClientEmail} onChange={(e) => setFirebaseClientEmail(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Private Key</label>
              <input type="password" value={firebasePrivateKey} onChange={(e) => setFirebasePrivateKey(e.target.value)} placeholder={String(masked.firebasePrivateKeyMasked || '-----BEGIN PRIVATE KEY-----...')} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
          </div>
        </div>

        <div className="border-t border-[#EEF3F0] pt-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#059669]">
            ImageKit.io Storage &amp; Google Maps
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="text-xs font-semibold text-slate-600">Storage Provider</label>
              <select value={storageProvider} onChange={(e) => setStorageProvider(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs">
                <option value="imagekit">ImageKit.io</option>
                <option value="local">Local Disk</option>
                <option value="s3">AWS S3</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">ImageKit ID</label>
              <input value={imagekitId} onChange={(e) => setImagekitId(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">ImageKit URL Endpoint</label>
              <input value={imagekitUrlEndpoint} onChange={(e) => setImagekitUrlEndpoint(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">ImageKit Public Key</label>
              <input value={imagekitPublicKey} onChange={(e) => setImagekitPublicKey(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">ImageKit Private Key</label>
              <input type="password" value={imagekitPrivateKey} onChange={(e) => setImagekitPrivateKey(e.target.value)} placeholder={String(masked.imagekitPrivateKeyMasked || 'private_...')} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Google Maps API Key</label>
              <input value={googleMapsApiKey} onChange={(e) => setGoogleMapsApiKey(e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-xs" />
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
            className="rounded-xl bg-[#064E3B] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
          >
            {updateMutation.isPending ? 'Saving...' : 'Save All Settings & API Keys'}
          </button>
          {saved && (
            <p className="text-xs font-semibold text-[#059669]">
              All business rules &amp; integration keys saved dynamically to MongoDB and live now.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
