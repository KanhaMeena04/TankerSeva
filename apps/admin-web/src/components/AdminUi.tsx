import React from 'react';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export type StatTone = 'green' | 'blue' | 'amber' | 'rose' | 'purple';

const STAT_STYLES: Record<
  StatTone,
  { card: string; iconWrap: string; icon: string; badge: string; watermark: string }
> = {
  green: {
    card: 'bg-gradient-to-br from-[#EAFBF1] via-[#F2FCF6] to-[#E5F9ED] border-[#CBEED8]',
    iconWrap: 'bg-[#D0F4DF]',
    icon: 'text-[#059669]',
    badge: 'bg-[#CCF2DC] text-[#047857]',
    watermark: 'text-[#10B981]/15',
  },
  blue: {
    card: 'bg-gradient-to-br from-[#EDF5FF] via-[#F3F8FF] to-[#E6F1FE] border-[#CFE2FC]',
    iconWrap: 'bg-[#D4E7FE]',
    icon: 'text-[#2563EB]',
    badge: 'bg-[#D4E7FE] text-[#1D4ED8]',
    watermark: 'text-[#3B82F6]/15',
  },
  amber: {
    card: 'bg-gradient-to-br from-[#FFF9E8] via-[#FFFCF2] to-[#FEF5DC] border-[#FBE6B4]',
    iconWrap: 'bg-[#FDEFC6]',
    icon: 'text-[#D97706]',
    badge: 'bg-[#FDECC0] text-[#B45309]',
    watermark: 'text-[#F59E0B]/15',
  },
  rose: {
    card: 'bg-gradient-to-br from-[#FFF0F1] via-[#FFF6F6] to-[#FDE8EA] border-[#FBCFD4]',
    iconWrap: 'bg-[#FBD7DC]',
    icon: 'text-[#DC2626]',
    badge: 'bg-[#FBD7DC] text-[#B91C1C]',
    watermark: 'text-[#EF4444]/15',
  },
  purple: {
    card: 'bg-gradient-to-br from-[#F4F0FF] via-[#F8F6FF] to-[#EFE9FE] border-[#E0D4FC]',
    iconWrap: 'bg-[#E5DBFE]',
    icon: 'text-[#7C3AED]',
    badge: 'bg-[#E5DBFE] text-[#6D28D9]',
    watermark: 'text-[#8B5CF6]/15',
  },
};

export function StatCard({
  label,
  value,
  badge,
  sub,
  tone = 'green',
  icon: Icon,
  compact = false,
}: {
  label: string;
  value: string | number;
  badge?: string;
  sub?: string;
  tone?: StatTone;
  icon: React.ComponentType<{ className?: string }>;
  compact?: boolean;
}) {
  const s = STAT_STYLES[tone];
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border ${s.card} ${
        compact ? 'px-4 py-3.5' : 'px-5 py-4'
      } transition hover:shadow-sm`}
    >
      <div className="relative z-10 flex items-center gap-3.5">
        <div
          className={`flex shrink-0 items-center justify-center rounded-full ${s.iconWrap} ${
            compact ? 'h-10 w-10' : 'h-12 w-12'
          }`}
        >
          <Icon className={`${compact ? 'h-5 w-5' : 'h-5 w-5'} ${s.icon}`} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-slate-700">{label}</div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <span
              className={`${
                compact ? 'text-xl' : 'text-2xl'
              } font-extrabold tracking-tight text-[#0F172A]`}
            >
              {value}
            </span>
            {badge && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${s.badge}`}>
                {badge}
              </span>
            )}
          </div>
          {sub && <div className="mt-1 truncate text-[11px] font-medium text-slate-500">{sub}</div>}
        </div>
      </div>
      <Icon
        className={`pointer-events-none absolute -bottom-2 -right-2 h-16 w-16 ${s.watermark}`}
      />
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  breadcrumb,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  breadcrumb?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DFF6EA] text-[#059669]">
          <Icon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-xs font-medium text-slate-500">{subtitle}</p>}
        </div>
      </div>

      <div className="flex flex-col items-end gap-2">
        {breadcrumb && (
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/" className="hover:text-[#059669]">
              <Home className="h-3.5 w-3.5" />
            </Link>
            <span>/</span>
            <span>Admin</span>
            <span>/</span>
            <span className="font-semibold text-[#059669]">{breadcrumb}</span>
          </div>
        )}
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}

export function HeroBanner({
  title,
  subtitle,
  icon: Icon,
  variant = 'tanker',
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  variant?: 'tanker' | 'shield' | 'city' | 'society';
  children?: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#CBEAD9] bg-gradient-to-r from-[#E4F7ED] via-[#EFFBF5] to-[#DEF4EA] px-5 py-4">
      <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1 space-y-2">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#C9F0DA] text-[#059669]">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">{title}</h2>
              <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-slate-600">{subtitle}</p>
            </div>
          </div>
          {children}
        </div>

        <div className="hidden shrink-0 items-center pr-2 lg:flex" aria-hidden="true">
          <svg viewBox="0 0 210 90" className="h-20 w-48">
            <circle cx="155" cy="50" r="38" fill="#BCEAD0" opacity="0.45" />
            {variant === 'city' && (
              <g>
                <path
                  d="M42 20c-8 0-14 6-14 14 0 11 14 26 14 26s14-15 14-26c0-8-6-14-14-14z"
                  fill="#059669"
                />
                <circle cx="42" cy="34" r="5" fill="#fff" />
              </g>
            )}
            {variant === 'society' && (
              <g>
                <rect x="34" y="16" width="38" height="60" rx="3" fill="#fff" stroke="#BCEAD0" />
                <rect x="42" y="24" width="8" height="8" rx="1" fill="#059669" opacity="0.35" />
                <rect x="56" y="24" width="8" height="8" rx="1" fill="#059669" opacity="0.35" />
                <rect x="42" y="38" width="8" height="8" rx="1" fill="#059669" opacity="0.35" />
                <rect x="56" y="38" width="8" height="8" rx="1" fill="#059669" opacity="0.35" />
                <rect x="42" y="52" width="8" height="8" rx="1" fill="#059669" opacity="0.35" />
                <rect x="56" y="52" width="8" height="8" rx="1" fill="#059669" opacity="0.35" />
              </g>
            )}
            {/* Tanker truck illustration */}
            <rect x="82" y="30" width="68" height="32" rx="14" fill="#38BDF8" />
            <rect x="82" y="38" width="68" height="16" fill="#0284C7" opacity="0.25" />
            <path d="M116 36c-3 5-6 8-6 12a6 6 0 0012 0c0-4-3-7-6-12z" fill="#fff" />
            <path d="M150 38h20l8 12v14h-28V38z" fill="#064E3B" />
            <path d="M155 43h12l5 8h-17v-8z" fill="#BAE6FD" />
            <rect x="78" y="60" width="102" height="6" rx="3" fill="#0F172A" />
            <circle cx="100" cy="68" r="9" fill="#0F172A" />
            <circle cx="100" cy="68" r="4" fill="#CBD5E1" />
            <circle cx="164" cy="68" r="9" fill="#0F172A" />
            <circle cx="164" cy="68" r="4" fill="#CBD5E1" />
            {variant === 'shield' && (
              <g>
                <rect x="18" y="24" width="46" height="44" rx="8" fill="#fff" stroke="#A7F3D0" />
                <circle cx="41" cy="40" r="7" fill="#D1FAE5" />
                <path d="M28 56h26" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
                <circle cx="62" cy="62" r="10" fill="#059669" />
                <path d="M57.5 62l3 3 6-6" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}

export type PillTone = 'green' | 'blue' | 'amber' | 'rose' | 'purple' | 'slate';

const PILL_STYLES: Record<PillTone, { wrap: string; dot: string }> = {
  green: { wrap: 'bg-[#DCFCE7] text-[#15803D]', dot: 'bg-[#16A34A]' },
  blue: { wrap: 'bg-[#DBEAFE] text-[#1D4ED8]', dot: 'bg-[#2563EB]' },
  amber: { wrap: 'bg-[#FEF3C7] text-[#B45309]', dot: 'bg-[#D97706]' },
  rose: { wrap: 'bg-[#FEE2E2] text-[#B91C1C]', dot: 'bg-[#DC2626]' },
  purple: { wrap: 'bg-[#EDE9FE] text-[#6D28D9]', dot: 'bg-[#7C3AED]' },
  slate: { wrap: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
};

export function StatusPill({
  label,
  tone = 'slate',
  dot = true,
}: {
  label: string;
  tone?: PillTone;
  dot?: boolean;
}) {
  const s = PILL_STYLES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.wrap}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />}
      {label}
    </span>
  );
}
