import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Droplet, HelpCircle, MessageSquare, Shield, Truck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold text-slate-900">About TankerSeva</h1>
      <p className="text-slate-600 leading-relaxed">
        TankerSeva is a multi-city digital water-tech marketplace connecting residential homes,
        apartments, commercial facilities, and societies with verified water tanker suppliers. Every
        supplier and tanker undergoes document verification, and every delivery is backed by live
        GPS tracking and 4-digit Gate PIN confirmation.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Shield className="h-6 w-6 text-brand-primary" />
          <h3 className="mt-2 font-bold">Verified Fleet</h3>
          <p className="mt-1 text-xs text-slate-600">
            RC, insurance, fitness, permit, and supplier KYC verification.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Droplet className="h-6 w-6 text-brand-secondary" />
          <h3 className="mt-2 font-bold">Measured Capacities</h3>
          <p className="mt-1 text-xs text-slate-600">
            Standardized 3,000 L, 6,000 L (Half/Full) and 10,000 L (Half/Full) tankers.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Truck className="h-6 w-6 text-emerald-600" />
          <h3 className="mt-2 font-bold">Multi-City Ready</h3>
          <p className="mt-1 text-xs text-slate-600">
            Dynamic city pricing, delivery windows, slot capacities, and live dispatch.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ServicesPage() {
  const { data: catalogRes } = useQuery({
    queryKey: ['services-catalog'],
    queryFn: () => api.pricing.getCatalog(),
  });
  const tankers = catalogRes?.data?.tankers ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 space-y-8">
      <h1 className="text-3xl font-bold text-slate-900">Our Water Delivery Services</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {tankers.map((t) => (
          <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#123456]">{t.title}</h2>
            <p className="text-sm text-slate-600">{t.description}</p>
            <p className="text-xs font-semibold text-[#0878C9]">ETA: {t.deliveryTimeLabel}</p>
            <Link
              to={`/book?capacity=${t.capacityLiters}`}
              className="inline-block text-sm font-semibold text-brand-primary"
            >
              Book {t.capacityLiters.toLocaleString('en-IN')} L →
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactSupportPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('DELIVERY');
  const [description, setDescription] = useState('');

  const { data: ticketsRes } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => api.support.listMyTickets(),
    enabled: Boolean(user),
  });

  const createMutation = useMutation({
    mutationFn: () => api.support.createTicket({ category, subject, description }),
    onSuccess: () => {
      setSubject('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    createMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
          <MessageSquare className="h-7 w-7 text-brand-primary" />
          <span>Contact Us &amp; Support</span>
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Submit a support ticket or track your existing inquiries.
        </p>
      </div>

      {user ? (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="DELIVERY">Delivery Issue</option>
              <option value="PAYMENT">Payment / Refund</option>
              <option value="QUALITY">Water Quality</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe your issue..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Submit Support Ticket
          </button>
        </form>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Please{' '}
          <Link to="/login" className="text-brand-primary font-semibold underline">
            login
          </Link>{' '}
          to raise and track support tickets.
        </div>
      )}

      {(ticketsRes?.data ?? []).length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="font-bold text-slate-900">Your Support Tickets</h2>
          {ticketsRes!.data.map((t) => (
            <div key={t.id} className="border-t border-slate-100 pt-3 flex justify-between text-sm">
              <div>
                <div className="font-semibold">
                  {t.subject}{' '}
                  <span className="font-mono text-xs text-slate-400">({t.ticketCode})</span>
                </div>
                <div className="text-xs text-slate-500">{t.description}</div>
              </div>
              <span className="text-xs font-semibold text-brand-primary">{t.status}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FaqsPage() {
  const { data: cmsRes } = useQuery({
    queryKey: ['public-cms-faqs'],
    queryFn: () => api.cms.listPublic('FAQ'),
  });
  const faqs = (cmsRes?.data ?? []).map((item) => ({ q: item.title, a: item.body }));

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
        <HelpCircle className="h-7 w-7 text-brand-primary" />
        <span>Frequently Asked Questions</span>
      </h1>
      {faqs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          FAQs are managed dynamically in the TankerSeva Admin CMS and will appear here once published.
        </div>
      ) : (
        <div className="space-y-4">
          {faqs.map((f, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">{f.q}</h3>
              <p className="mt-1 text-sm text-slate-600">{f.a}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PolicyPage({ title, content }: { title: string; content: string }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-4">
      <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
        {content}
      </div>
    </div>
  );
}
