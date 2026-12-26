import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import type { SupplierProfileDTO } from '@tankerseva/shared-types';
import { DataTable } from '../components/DataTable';
import { adminApi, adminHttpClient } from '../services/api';

export function SuppliersPage() {
  const queryClient = useQueryClient();
  const [filterType, setFilterType] = useState<'ALL' | 'INDIVIDUAL_OWNER' | 'MULTIPLE_TANKER_OWNER'>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('+91');
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [cityId, setCityId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [panNumber, setPanNumber] = useState('ABCDE1234F');
  const [accountNumber, setAccountNumber] = useState('50100012345678');
  const [ifscCode, setIfscCode] = useState('HDFC0001234');
  const [loginPin, setLoginPin] = useState('');

  const { data: supRes } = useQuery({
    queryKey: ['admin-suppliers'],
    queryFn: () => adminApi.admin.listSuppliers({ page: 1, limit: 100 }),
  });

  const { data: citiesRes } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => adminApi.admin.listCities(),
  });
  const cities = citiesRes?.data ?? [];

  const { data: zonesRes } = useQuery({
    queryKey: ['city-zones-admin', cityId || cities[0]?.id],
    queryFn: () => adminApi.cities.listZones(cityId || cities[0].id),
    enabled: Boolean(cityId || cities[0]?.id),
  });
  const zones = zonesRes?.data ?? [];

  const verifyMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      adminApi.admin.verifySupplier(id, { verificationStatus: status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] }),
  });

  const manualCreateMutation = useMutation({
    mutationFn: async () => {
      const targetCity = cities.find((c) => c.id === cityId) ?? cities[0];
      const targetZone = zones.find((z) => z.id === zoneId) ?? zones[0];
      const res = await adminApi.admin.createSupplierManual({
        ownerName,
        mobile,
        businessName,
        businessAddress,
        cityId: targetCity.id,
        zoneIds: targetZone ? [targetZone.id] : [],
        serviceLocation: targetCity.center,
        panNumber: panNumber.toUpperCase(),
        loginPin: loginPin.trim() || undefined,
        bankDetails: {
          accountHolderName: ownerName,
          bankName: 'HDFC Bank',
          accountNumber,
          ifscCode: ifscCode.toUpperCase(),
        },
        autoApprove: true,
      } as Parameters<typeof adminApi.admin.createSupplierManual>[0] & { loginPin?: string });
      return res.data as unknown as { temporaryPin: string; mobile: string };
    },
    onSuccess: (data) => {
      setCreatedCreds(
        `Pre-Approved Supplier created! Login Mobile: ${data.mobile || mobile} · 4-Digit Login PIN: ${data.temporaryPin}`
      );
      setLoginPin('');
      setShowCreate(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-suppliers'] });
    },
  });

  const columns: ColumnDef<SupplierProfileDTO, unknown>[] = [
    { accessorKey: 'businessName', header: 'Business Name' },
    { accessorKey: 'ownerName', header: 'Owner' },
    { accessorKey: 'mobile', header: 'Mobile' },
    { accessorKey: 'verificationStatus', header: 'Verification' },
    { accessorKey: 'availability', header: 'Availability' },
    {
      header: 'Reliability',
      cell: ({ row }) => `${row.original.reliabilityScore}%`,
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => verifyMutation.mutate({ id: row.original.id, status: 'APPROVED' })}
            className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
          >
            Approve
          </button>
          <button
            type="button"
            onClick={() => verifyMutation.mutate({ id: row.original.id, status: 'REJECTED' })}
            className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={() => verifyMutation.mutate({ id: row.original.id, status: 'SUSPENDED' })}
            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700"
          >
            Suspend
          </button>
        </div>
      ),
    },
  ];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    manualCreateMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#123456]">Supplier Onboarding & Verification</h1>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="rounded-xl bg-brand-primary px-4 py-2 text-sm font-semibold text-white"
        >
          {showCreate ? 'Close Form' : '+ Manual Onboard Supplier'}
        </button>
      </div>

      {createdCreds && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 font-semibold">
          {createdCreds}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['ALL', 'All Suppliers'],
            ['INDIVIDUAL_OWNER', 'Individual Owners'],
            ['MULTIPLE_TANKER_OWNER', 'Multiple Tanker / Fleet Owners'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilterType(key)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              filterType === key
                ? 'bg-[#0878C9] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required placeholder="Owner Name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Mobile (+91...)" value={mobile} onChange={(e) => setMobile(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Business Name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Business Address" value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={cityId || cities[0]?.id || ''} onChange={(e) => setCityId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={zoneId || zones[0]?.id || ''} onChange={(e) => setZoneId(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
          </select>
          <input required placeholder="PAN (ABCDE1234F)" value={panNumber} onChange={(e) => setPanNumber(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="Bank Account No." value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required placeholder="IFSC Code" value={ifscCode} onChange={(e) => setIfscCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input
            placeholder="4-Digit Login PIN (blank = auto-generate)"
            value={loginPin}
            maxLength={4}
            onChange={(e) => setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="sm:col-span-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-emerald-700">
              Admin-added partners are Pre-Approved for immediate PIN login.
            </span>
            <button type="submit" disabled={manualCreateMutation.isPending} className="rounded-lg bg-brand-primary px-5 py-2 text-sm font-semibold text-white">
              Create & Pre-Approve Supplier
            </button>
          </div>
        </form>
      )}

      <DataTable columns={columns} data={supRes?.data.items ?? []} searchPlaceholder="Search suppliers..." />
    </div>
  );
}

interface FleetRow {
  _id: string;
  vehicleNumber: string;
  capacityLiters: number;
  waterEligibility: string[];
  status: string;
  documentsVerified: boolean;
  supplierId?: { businessName?: string };
}

export function FleetPage() {
  const { data } = useQuery({
    queryKey: ['admin-fleet'],
    queryFn: () => adminHttpClient.get<FleetRow[]>('/admin/fleet'),
  });

  const columns: ColumnDef<FleetRow, unknown>[] = [
    { accessorKey: 'vehicleNumber', header: 'Vehicle Number' },
    {
      header: 'Supplier',
      cell: ({ row }) => row.original.supplierId?.businessName ?? 'N/A',
    },
    {
      header: 'Capacity',
      cell: ({ row }) => `${row.original.capacityLiters.toLocaleString()} L`,
    },
    {
      header: 'Tanker Spec',
      cell: ({ row }) => (row.original as { vehicleCategory?: string }).vehicleCategory || 'Water Tanker',
    },
    { accessorKey: 'status', header: 'Status' },
    {
      header: 'Docs Verified',
      cell: ({ row }) => (row.original.documentsVerified ? 'Yes' : 'Pending'),
    },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#123456]">Fleet Tankers</h1>
      <DataTable columns={columns} data={data?.data ?? []} searchPlaceholder="Search vehicles..." />
    </div>
  );
}
