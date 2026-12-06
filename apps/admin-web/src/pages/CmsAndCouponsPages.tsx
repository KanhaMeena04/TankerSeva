import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Tag, Trash2 } from 'lucide-react';
import { formatCurrencyMinor } from '@tankerseva/shared-types';
import { adminApi } from '../services/api';

interface CmsRow {
  id: string;
  type: 'BANNER' | 'FAQ' | 'POLICY' | 'HOMEPAGE_SECTION';
  slug: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string;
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
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [sortOrder, setSortOrder] = useState('1');

  const { data } = useQuery({
    queryKey: ['admin-cms'],
    queryFn: () => adminApi.admin.listCms(),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi.admin.saveCms({
        type,
        slug: slug.trim().toLowerCase().replace(/\s+/g, '-'),
        title,
        subtitle: subtitle || undefined,
        body,
        imageUrl: imageUrl || undefined,
        language,
        sortOrder: Number(sortOrder) || 0,
        isActive: true,
      }),
    onSuccess: () => {
      setSlug('');
      setTitle('');
      setSubtitle('');
      setBody('');
      setImageUrl('');
      void queryClient.invalidateQueries({ queryKey: ['admin-cms'] });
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
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Megaphone className="h-5 w-5 text-brand-primary" />
        <h1 className="text-xl font-bold text-[#100C0D]">Banners, FAQs & Dynamic CMS Content</h1>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as CmsRow['type'])}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="BANNER">Promotional Banner</option>
            <option value="HOMEPAGE_SECTION">Homepage Section</option>
            <option value="FAQ">FAQ Item</option>
            <option value="POLICY">Policy Page (terms/privacy/refund)</option>
          </select>
          <input
            required
            placeholder="Unique Slug (e.g. summer-offer-banner)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
          </select>
          <input
            type="number"
            placeholder="Sort Order"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            required
            placeholder="Title / Question"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Subtitle / Badge (optional)"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            placeholder="Banner Image URL (optional)"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <textarea
          required
          rows={3}
          placeholder="Content / Answer / Policy Text..."
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />

        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-xl bg-brand-primary px-5 py-2 text-sm font-semibold text-white"
        >
          Save / Publish CMS Content
        </button>
      </form>

      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#E3DCD2] px-2 py-0.5 text-[11px] font-bold text-brand-primary">
                  {row.type}
                </span>
                <span className="font-mono text-xs text-slate-400">{row.slug}</span>
                <span className="text-xs text-slate-400">({row.language})</span>
              </div>
              <div className="font-bold text-[#100C0D]">{row.title}</div>
              {row.subtitle && <div className="text-xs font-medium text-[#013328]">{row.subtitle}</div>}
              <p className="text-xs text-slate-600 whitespace-pre-line">{row.body}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleMutation.mutate(row)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  row.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {row.isActive ? 'Published' : 'Hidden'}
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
                  setLanguage(row.language);
                  setSortOrder(String(row.sortOrder));
                }}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(row.id)}
                className="p-1.5 text-red-500 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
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
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FLAT_MINOR'>('FLAT_MINOR');
  const [discountValue, setDiscountValue] = useState('100');
  const [minOrderInr, setMinOrderInr] = useState('500');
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
          discountType === 'FLAT_MINOR' ? Math.round(Number(discountValue) * 100) : Number(discountValue),
        minOrderMinor: Math.round(Number(minOrderInr) * 100),
        validFrom: new Date().toISOString(),
        validUntil: new Date(`${validUntil}T23:59:59Z`).toISOString(),
      }),
    onSuccess: () => {
      setCode('');
      setTitle('');
      void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (c: CouponRow) => adminApi.admin.updateCoupon(c.id, { isActive: !c.isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] }),
  });

  const coupons = (data?.data as unknown as CouponRow[]) ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Tag className="h-5 w-5 text-brand-primary" />
        <h1 className="text-xl font-bold text-[#100C0D]">Coupons & Promotional Offers</h1>
      </div>

      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm grid grid-cols-2 sm:grid-cols-6 gap-3">
        <input required placeholder="Code (SAVE100)" value={code} onChange={(e) => setCode(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" />
        <input required placeholder="Offer Title" value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'PERCENT' | 'FLAT_MINOR')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="FLAT_MINOR">Flat INR</option>
          <option value="PERCENT">Percent %</option>
        </select>
        <input required type="number" placeholder={discountType === 'FLAT_MINOR' ? 'Discount INR' : 'Discount %'} value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input required type="number" placeholder="Min Order INR" value={minOrderInr} onChange={(e) => setMinOrderInr(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <input required type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <div className="col-span-2 sm:col-span-6">
          <button type="submit" disabled={createMutation.isPending} className="rounded-xl bg-brand-primary px-5 py-2 text-sm font-semibold text-white">
            Create Coupon
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {coupons.map((c) => (
          <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-mono text-base font-bold text-brand-primary">{c.code}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                  {c.isActive ? 'Active' : 'Disabled'}
                </span>
              </div>
              <div className="mt-1 text-sm font-semibold text-[#100C0D]">{c.title}</div>
              <div className="mt-1 text-xs text-slate-500">
                Value: {c.discountType === 'PERCENT' ? `${c.discountValue}%` : formatCurrencyMinor(c.discountValue)} · Min Order: {formatCurrencyMinor(c.minOrderMinor)}
              </div>
              <div className="text-xs text-slate-400">
                Used {c.usedCount}/{c.usageLimit} · Valid till {new Date(c.validUntil).toLocaleDateString()}
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleMutation.mutate(c)}
              className="rounded-lg border border-slate-300 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {c.isActive ? 'Disable Coupon' : 'Enable Coupon'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
