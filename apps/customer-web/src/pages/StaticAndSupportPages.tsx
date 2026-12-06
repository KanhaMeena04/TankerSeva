import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CheckCircle2, Droplet, HelpCircle, MessageSquare, Shield, Truck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold text-slate-900">About TankerSeva</h1>
      <p className="text-slate-600 leading-relaxed">
        TankerSeva is a multi-city digital marketplace connecting residential communities, commercial facilities, and construction sites with verified water tanker suppliers. Every supplier and vehicle undergoes document verification, and every delivery is backed by live GPS tracking and OTP confirmation.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Shield className="h-6 w-6 text-brand-primary" />
          <h3 className="mt-2 font-bold">Verified Fleet</h3>
          <p className="mt-1 text-xs text-slate-600">RC, insurance, fitness, permit, and source verification.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Droplet className="h-6 w-6 text-brand-secondary" />
          <h3 className="mt-2 font-bold">Strict Segregation</h3>
          <p className="mt-1 text-xs text-slate-600">Drinking and non-drinking tankers are never mixed.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <Truck className="h-6 w-6 text-emerald-600" />
          <h3 className="mt-2 font-bold">Multi-City Ready</h3>
          <p className="mt-1 text-xs text-slate-600">Zone-level pricing, slot capacities, and live dispatch.</p>
        </div>
      </div>
    </div>
  );
}

export function ServicesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 space-y-8">
      <h1 className="text-3xl font-bold text-slate-900">Our Water Delivery Services</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="text-xl font-bold text-brand-primary">Drinking Water Supply</h2>
          <p className="text-sm text-slate-600">
            Potable drinking water delivered in dedicated food-grade/clean tankers for housing societies, hospitals, hotels, and households.
          </p>
          <Link to="/book?category=DRINKING" className="inline-block text-sm font-semibold text-brand-primary">
            Book Drinking Water →
          </Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="text-xl font-bold text-emerald-700">Non-Drinking & Commercial Supply</h2>
          <p className="text-sm text-slate-600">
            High-capacity tankers (up to 20,000L) for construction curing, borewell recharge, industrial cooling, and landscaping.
          </p>
          <Link to="/book?category=NON_DRINKING" className="inline-block text-sm font-semibold text-emerald-700">
            Book Non-Drinking Water →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function WaterCategoryPage({ mode }: { mode: 'DRINKING' | 'NON_DRINKING' }) {
  const isDrinking = mode === 'DRINKING';
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold text-slate-900">
        {isDrinking ? 'Drinking Water Tanker Delivery' : 'Non-Drinking Water Tanker Delivery'}
      </h1>
      <p className="text-slate-600">
        {isDrinking
          ? 'Sourced from verified potable water suppliers with strict source verification and manual compliance checks.'
          : 'Cost-effective utility water delivery for construction, gardening, cleaning, and commercial operations.'}
      </p>
      <ul className="space-y-2 text-sm text-slate-700">
        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Capacities from 2,000L to 20,000L</li>
        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Instant or scheduled time-slot delivery</li>
        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Real-time GPS tracking and 4-digit OTP completion</li>
      </ul>
      <Link
        to={`/book?category=${mode}`}
        className="inline-flex rounded-xl bg-brand-primary px-6 py-3 text-sm font-semibold text-white"
      >
        Book {isDrinking ? 'Drinking' : 'Non-Drinking'} Tanker
      </Link>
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
          <span>Contact Us & Support</span>
        </h1>
        <p className="mt-1 text-sm text-slate-600">Submit a support ticket or track your existing inquiries.</p>
      </div>

      {user ? (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm">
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
          Please <Link to="/login" className="text-brand-primary font-semibold underline">login</Link> to raise and track support tickets.
        </div>
      )}

      {(ticketsRes?.data ?? []).length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="font-bold text-slate-900">Your Support Tickets</h2>
          {ticketsRes!.data.map((t) => (
            <div key={t.id} className="border-t border-slate-100 pt-3 flex justify-between text-sm">
              <div>
                <div className="font-semibold">{t.subject} <span className="font-mono text-xs text-slate-400">({t.ticketCode})</span></div>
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
  const dynamicFaqs = (cmsRes?.data ?? []).map((item) => ({ q: item.title, a: item.body }));
  const faqs =
    dynamicFaqs.length > 0
      ? dynamicFaqs
      : [
          { q: 'How does Instant vs Scheduled booking work?', a: 'Instant booking dispatches the nearest verified supplier immediately; Scheduled booking lets you reserve a future date & time slot and reveals supplier details 2 hours prior.' },
          { q: 'Can I book both drinking and non-drinking water together?', a: 'Yes! Selecting Both creates two separate service items with dedicated tankers so drinking and non-drinking water are never mixed.' },
          { q: 'How is remaining balance collected?', a: 'You can pay the remaining balance online in-app or directly via cash/UPI to the supplier upon delivery verification.' },
        ];
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 space-y-6">
      <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
        <HelpCircle className="h-7 w-7 text-brand-primary" />
        <span>Frequently Asked Questions</span>
      </h1>
      <div className="space-y-4">
        {faqs.map((f, i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold text-slate-900">{f.q}</h3>
            <p className="mt-1 text-sm text-slate-600">{f.a}</p>
          </div>
        ))}
      </div>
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
