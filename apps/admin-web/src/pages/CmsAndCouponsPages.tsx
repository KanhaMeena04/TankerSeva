import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  BadgePercent,
  Calendar,
  CheckCircle2,
  Edit3,
  Megaphone,
  Plus,
  RotateCcw,
  Tag,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { PageHeader, StatCard, StatusPill } from '../components/AdminUi';
import { DataTable } from '../components/DataTable';
import { ImageUploadField } from '../components/ImageUploadField';
import { adminApi, adminHttpClient } from '../services/api';

interface CmsRow {
  id: string;
  type: 'BANNER' | 'FAQ' | 'POLICY' | 'HOMEPAGE_SECTION';
  slug: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string;
  targetPlatform?: 'BOTH' | 'CUSTOMER_APP' | 'CUSTOMER_WEB';
  language: 'en' | 'hi';
  sortOrder: number;
  isActive: boolean;
}

export function CmsManagerPage() {
  const queryClient = useQueryClient();
  const [type, setType] = useState<CmsRow['type']>('BANNER');
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [targetPlatform, setTargetPlatform] = useState<'BOTH' | 'CUSTOMER_APP' | 'CUSTOMER_WEB'>('BOTH');
  const [platformTab, setPlatformTab] = useState<'ALL' | 'CUSTOMER_APP' | 'CUSTOMER_WEB'>('ALL');
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [sortOrder, setSortOrder] = useState('1');
  const [cmsToast, setCmsToast] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-cms'],
    queryFn: () => adminApi.admin.listCms(),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const resolvedSlug =
        slug.trim().toLowerCase().replace(/\s+/g, '-') ||
        `${type.toLowerCase()}-${Date.now().toString(36)}`;
      return adminApi.admin.saveCms({
        type,
        slug: resolvedSlug,
        title: title.trim() || (type === 'BANNER' ? 'Promotional Banner' : ''),
        subtitle: subtitle || undefined,
        body: body.trim(),
        imageUrl: imageUrl || undefined,
        targetPlatform,
        language,
        sortOrder: Number(sortOrder) || 0,
        isActive: true,
      } as Parameters<typeof adminApi.admin.saveCms>[0]);
    },
    onSuccess: () => {
      setSlug('');
      setTitle('');
      setSubtitle('');
      setBody('');
      setImageUrl('');
      setTargetPlatform('BOTH');
      setCmsToast('Banner / CMS content published!');
      setTimeout(() => setCmsToast(null), 3500);
      void queryClient.invalidateQueries({ queryKey: ['admin-cms'] });
    },
    onError: (err) => {
      setCmsToast(`Error: ${(err as { message?: string })?.message || 'Failed to save CMS'}`);
      setTimeout(() => setCmsToast(null), 4000);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (row: CmsRow) => adminApi.admin.updateCms(row.id, { isActive: !row.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-cms'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.admin.deleteCms(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-cms'] }),
  });

  const rows = (data?.data as unknown as CmsRow[]) ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Banners & CMS"
        subtitle="Manage promotional banners, FAQs, homepage sections and policy pages."
        icon={Megaphone}
        breadcrumb="Banners & CMS"
      />

      {cmsToast && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#064E3B]">
          {cmsToast}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CmsRow['type'])}
            className="rounded-xl px-3 py-2 text-xs"
          >
            <option value="BANNER">Promotional Banner</option>
            <option value="HOMEPAGE_SECTION">Homepage Section</option>
            <option value="FAQ">FAQ Item</option>
            <option value="POLICY">Policy Page (terms/privacy/refund)</option>
          </select>
          <select
            value={targetPlatform}
            onChange={(e) =>
              setTargetPlatform(e.target.value as 'BOTH' | 'CUSTOMER_APP' | 'CUSTOMER_WEB')
            }
            className="rounded-xl px-3 py-2 text-xs font-semibold"
          >
            <option value="BOTH">App &amp; Website (Both)</option>
            <option value="CUSTOMER_APP">Customer App Only</option>
            <option value="CUSTOMER_WEB">Customer Website Only</option>
          </select>
          <input
            required={type !== 'BANNER'}
            placeholder="Unique Slug (auto-generated if blank)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            className="rounded-xl px-3 py-2 text-xs"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
          </select>
          <input
            type="number"
            placeholder="Sort Order"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            required={type !== 'BANNER'}
            placeholder={type === 'BANNER' ? 'Title (Optional for image banner)' : 'Title / Question *'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
          <input
            placeholder="Subtitle / Badge (optional)"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="rounded-xl px-3 py-2 text-xs"
          />
        </div>

        <ImageUploadField
          label="Banner / Section Image (Upload from computer or paste URL)"
          value={imageUrl}
          onChange={setImageUrl}
          folder="banners"
        />

        <textarea
          required={type !== 'BANNER'}
          rows={3}
          placeholder={type === 'BANNER' ? 'Content / Description (Optional for image banner)...' : 'Content / Answer / Policy Text...'}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-xl px-3 py-2 text-xs"
        />

        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
        >
          {saveMutation.isPending ? 'Publishing...' : 'Save / Publish CMS Content'}
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        {(['ALL', 'CUSTOMER_APP', 'CUSTOMER_WEB'] as const).map((pt) => (
          <button
            key={pt}
            type="button"
            onClick={() => setPlatformTab(pt)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold ${
              platformTab === pt
                ? 'bg-[#064E3B] text-white'
                : 'border border-[#DCE6E2] bg-white text-slate-600'
            }`}
          >
            {pt === 'ALL' ? 'All Platforms' : pt === 'CUSTOMER_APP' ? 'Customer App' : 'Customer Website'}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {rows
          .filter((r) =>
            platformTab === 'ALL'
              ? true
              : (r.targetPlatform || 'BOTH') === platformTab || (r.targetPlatform || 'BOTH') === 'BOTH'
          )
          .map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E2EAE6] bg-white p-4 shadow-card"
          >
            <div className="flex max-w-2xl items-start gap-3">
              {row.imageUrl && (
                <img
                  src={row.imageUrl}
                  alt={row.title}
                  className="h-16 w-24 shrink-0 rounded-xl border border-slate-200 object-cover"
                />
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                    {row.type}
                  </span>
                  <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-bold text-[#0369A1]">
                    {row.targetPlatform === 'CUSTOMER_APP'
                      ? 'App Only'
                      : row.targetPlatform === 'CUSTOMER_WEB'
                        ? 'Website Only'
                        : 'App & Web'}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{row.slug}</span>
                  <span className="text-xs text-slate-400">({row.language})</span>
                </div>
                <div className="font-bold text-[#0F172A]">{row.title}</div>
                {row.subtitle && (
                  <div className="text-xs font-semibold text-[#059669]">{row.subtitle}</div>
                )}
                <p className="whitespace-pre-line text-xs text-slate-600">{row.body}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleMutation.mutate(row)}
                className="focus:outline-none"
              >
                <StatusPill
                  label={row.isActive ? 'Published' : 'Hidden'}
                  tone={row.isActive ? 'green' : 'slate'}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setType(row.type);
                  setSlug(row.slug);
                  setTitle(row.title);
                  setSubtitle(row.subtitle ?? '');
                  setBody(row.body);
                  setImageUrl(row.imageUrl ?? '');
                  setTargetPlatform(row.targetPlatform ?? 'BOTH');
                  setLanguage(row.language);
                  setSortOrder(String(row.sortOrder));
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6E2] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3 w-3" /> Edit
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(row.id)}
                className="rounded-lg bg-rose-50 p-1.5 text-rose-500 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface CouponRow {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT_MINOR';
  discountValue: number;
  minOrderMinor: number;
  usedCount: number;
  usageLimit: number;
  validUntil: string;
  isActive: boolean;
}

export function CouponsManagerPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT_MINOR'>('FLAT_MINOR');
  const [discountValue, setDiscountValue] = useState('');
  const [minOrderInr, setMinOrderInr] = useState('');
  const [couponToast, setCouponToast] = useState<string | null>(null);
  const [validUntil, setValidUntil] = useState(
    new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10)
  );

  const { data } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: () => adminApi.admin.listCoupons(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.createCoupon({
        code: code.toUpperCase().trim(),
        title,
        discountType,
        discountValue:
          discountType === 'FLAT_MINOR'
            ? Math.round(Number(discountValue) * 100)
            : Number(discountValue),
        minOrderMinor: Math.round(Number(minOrderInr) * 100),
        validFrom: new Date().toISOString(),
        validUntil: new Date(`${validUntil}T23:59:59Z`).toISOString(),
      }),
    onSuccess: () => {
      setCode('');
      setTitle('');
      setDiscountValue('');
      setMinOrderInr('');
      setCouponToast('Coupon created!');
      setTimeout(() => setCouponToast(null), 3000);
      void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (err) => {
      setCouponToast(`Error: ${(err as { message?: string })?.message || 'Failed to create coupon'}`);
      setTimeout(() => setCouponToast(null), 4000);
    },
  });

  const deleteCouponMutation = useMutation({
    mutationFn: (id: string) => adminHttpClient.delete(`/admin/coupons/${id}`),
    onSuccess: () => {
      setCouponToast('Coupon deleted.');
      setTimeout(() => setCouponToast(null), 3000);
      void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (c: CouponRow) => adminApi.admin.updateCoupon(c.id, { isActive: !c.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] }),
  });

  const coupons = (data?.data as unknown as CouponRow[]) ?? [];
  const activeCount = coupons.filter((c) => c.isActive).length;
  const totalUses = coupons.reduce((s, c) => s + (c.usedCount ?? 0), 0);

  const filtered = coupons.filter((c) => {
    if (statusFilter === 'ACTIVE' && !c.isActive) return false;
    if (statusFilter === 'INACTIVE' && c.isActive) return false;
    return true;
  });

  const columns: ColumnDef<CouponRow, unknown>[] = [
    {
      accessorKey: 'code',
      header: 'Coupon Code',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 font-mono text-xs font-bold text-[#15803D]">
          <Tag className="h-3 w-3" />
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: 'title',
      header: 'Offer Title',
      cell: ({ row }) => <span className="font-semibold text-[#0F172A]">{row.original.title}</span>,
    },
    {
      header: 'Discount',
      cell: ({ row }) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            row.original.discountType === 'PERCENT'
              ? 'bg-[#DBEAFE] text-[#1D4ED8]'
              : 'bg-[#DCFCE7] text-[#15803D]'
          }`}
        >
          {row.original.discountType === 'PERCENT'
            ? `${row.original.discountValue}% Off`
            : `${formatCurrencyMinor(row.original.discountValue)} Off`}
        </span>
      ),
    },
    {
      header: 'Min Order',
      cell: ({ row }) => (
        <span className="font-semibold text-[#0F172A]">
          {formatCurrencyMinor(row.original.minOrderMinor)}
        </span>
      ),
    },
    {
      header: 'Used / Limit',
      cell: ({ row }) => {
        const limit = row.original.usageLimit || 1;
        const pct = Math.min(100, Math.round((row.original.usedCount / limit) * 100));
        return (
          <div className="w-28 space-y-1">
            <div className="text-[11px] font-semibold text-slate-700">
              {row.original.usedCount.toLocaleString('en-IN')} /{' '}
              {row.original.usageLimit.toLocaleString('en-IN')}
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-[#16A34A]"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      header: 'Validity',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          Till{' '}
          {new Date(row.original.validUntil).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </span>
      ),
    },
    {
      header: 'Status',
      cell: ({ row }) => (
        <StatusPill
          label={row.original.isActive ? 'Active' : 'Inactive'}
          tone={row.original.isActive ? 'green' : 'slate'}
        />
      ),
    },
    {
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleMutation.mutate(row.original)}
            className="rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            {row.original.isActive ? 'Disable' : 'Enable'}
          </button>
          <button
            type="button"
            onClick={() => deleteCouponMutation.mutate(row.original.id)}
            className="rounded-lg bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
            title="Delete Coupon"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Coupons & Offers"
        subtitle="Create and manage discount coupons, promotional offers and special campaigns for customers."
        icon={Tag}
        breadcrumb="Coupons & Offers"
      />

      {couponToast && (
        <div className="rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-4 py-2.5 text-xs font-semibold text-[#064E3B]">
          {couponToast}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Coupons" value={coupons.length} tone="green" icon={Ticket} />
        <StatCard
          label="Active Coupons"
          value={activeCount}
          tone="blue"
          icon={CheckCircle2}
        />
        <StatCard
          label="Total Uses"
          value={totalUses.toLocaleString('en-IN')}
          tone="amber"
          icon={Users}
        />
        <StatCard
          label="Offer Campaigns"
          value={coupons.filter((c) => c.discountType === 'PERCENT').length}
          tone="purple"
          icon={BadgePercent}
        />
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[#E2EAE6] bg-white p-5 shadow-card"
      >
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#DFF6EA] text-[#059669]">
            <Plus className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-extrabold text-[#0F172A]">Create / Update Coupon</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Coupon Code *</label>
            <input
              required
              placeholder="e.g. SAVE100"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Offer Title *</label>
            <input
              required
              placeholder="e.g. Flat ₹100 Off on First Tanker"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Discount Type *
            </label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FLAT_MINOR')}
              className="w-full rounded-xl px-3 py-2 text-xs"
            >
              <option value="FLAT_MINOR">Flat INR</option>
              <option value="PERCENT">Percent %</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              {discountType === 'FLAT_MINOR' ? 'Discount Value (₹) *' : 'Discount (%) *'}
            </label>
            <input
              required
              type="number"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Min Order Value (₹) *
            </label>
            <input
              required
              type="number"
              value={minOrderInr}
              onChange={(e) => setMinOrderInr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Valid Till *</label>
            <input
              required
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full rounded-xl px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#064E3B] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#053E2F]"
          >
            <Plus className="h-3.5 w-3.5" /> Create Coupon
          </button>
          <button
            type="button"
            onClick={() => {
              setCode('');
              setTitle('');
              setDiscountValue('100');
              setMinOrderInr('500');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6E2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </form>

      <DataTable
        columns={columns}
        data={filtered}
        searchPlaceholder="Search coupons by code or title..."
        recordLabel="coupons"
        toolbar={
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#DCE6E2] bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        }
      />
    </div>
  );
}
