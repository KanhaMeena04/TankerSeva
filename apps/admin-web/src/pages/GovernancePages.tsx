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
      <h1 className="text-xl font-bold text-[#100C0D]">Customer Management</h1>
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
          <div className="font-semibold text-[#100C0D]">{row.original.subject}</div>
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
                className="rounded bg-[#CC8B65] px-2.5 py-1 text-[11px] font-semibold text-white"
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
      <h1 className="text-xl font-bold text-[#100C0D]">Support Tickets</h1>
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
      <h1 className="text-xl font-bold text-[#100C0D]">Administrative Audit Logs</h1>
      <DataTable columns={columns} data={data?.data.items ?? []} searchPlaceholder="Filter logs..." />
    </div>
  );
}

export function SettingsAdminPage() {
  const { data } = useQuery({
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
  const [autoApproveNonDrink, setAutoApproveNonDrink] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.data) {
      const s = data.data;
      if (s.instantAdvancePercent !== undefined) setInstantAdv(String(s.instantAdvancePercent));
      if (s.scheduledAdvancePercent !== undefined) setSchedAdv(String(s.scheduledAdvancePercent));
      if (s.platformFeePercent !== undefined) setPlatformFeePct(String(s.platformFeePercent));
      if (s.supplierCommissionPercent !== undefined) setCommissionPct(String(s.supplierCommissionPercent));
      if (s.taxPercent !== undefined) setTaxPct(String(s.taxPercent));
      if (s.supplierResponseTimeoutSeconds !== undefined) setTimeoutSec(String(s.supplierResponseTimeoutSeconds));
      if (s.scheduledVisibilityMinutes !== undefined) setVisibilityMin(String(s.scheduledVisibilityMinutes));
      if (s.autoApproveNonDrinkingSuppliers !== undefined) {
        setAutoApproveNonDrink(Boolean(s.autoApproveNonDrinkingSuppliers));
      }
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
        autoApproveNonDrinkingSuppliers: autoApproveNonDrink,
      }),
    onSuccess: () => setSaved(true),
  });

  return (
    <div className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
      <h1 className="text-xl font-bold text-[#100C0D]">Global Platform Configuration (Live Business Rules)</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
          <label className="block text-xs font-medium text-slate-600">Supplier Offer Timeout (seconds)</label>
          <input type="number" value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600">Scheduled Supplier Visibility (mins before slot)</label>
          <input type="number" value={visibilityMin} onChange={(e) => setVisibilityMin(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="flex items-center gap-2 pt-5">
          <input
            id="auto-approve"
            type="checkbox"
            checked={autoApproveNonDrink}
            onChange={(e) => setAutoApproveNonDrink(e.target.checked)}
          />
          <label htmlFor="auto-approve" className="text-xs font-medium text-slate-700">
            Auto-approve verified non-drinking suppliers
          </label>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          setSaved(false);
          updateMutation.mutate();
        }}
        className="rounded-xl bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white"
      >
        Save Global Settings
      </button>
      {saved && <p className="text-xs font-semibold text-emerald-700">Settings saved dynamically to MongoDB.</p>}
    </div>
  );
}
