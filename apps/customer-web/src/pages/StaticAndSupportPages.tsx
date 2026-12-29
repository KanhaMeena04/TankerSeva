import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Droplet, HelpCircle, MessageSquare, Shield, Truck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { api, httpClient } from '../services/api';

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
          <div key={t.id} className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#0F2752]">{t.title}</h2>
            <p className="text-sm text-slate-600">{t.description}</p>
            <p className="text-xs font-semibold text-[#0F2752]">ETA: {t.deliveryTimeLabel}</p>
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
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const { data: ticketsRes } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => api.support.listMyTickets(),
    enabled: Boolean(user),
    refetchInterval: 8000,
  });

  const createMutation = useMutation({
    mutationFn: () => api.support.createTicket({ category, subject, description }),
    onSuccess: () => {
      setSubject('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
  });

  const replyMutation = useMutation({
    mutationFn: ({ ticketId, text }: { ticketId: string; text: string }) =>
      httpClient.post(`/engagement/support/tickets/${ticketId}/messages`, { text }),
    onSuccess: (_res, vars) => {
      setReplyDrafts((prev) => ({ ...prev, [vars.ticketId]: '' }));
      void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    createMutation.mutate();
  };

  return (
    <div className="bg-[#F6E9C8] pb-16">
      {/* Support Hero Banner */}
      <section className="border-b border-[#E5D2A4] bg-[#F6E9C8] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EFE0B8] text-[#0F2752]">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h1 className="text-3xl font-extrabold text-[#0F2752] sm:text-4xl">
                Contact Us &amp;{' '}
                <span className="relative inline-block text-[#0F2752]">
                  Support
                  <span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-[#0F2752]" />
                </span>
              </h1>
            </div>
            <p className="mt-2.5 text-sm text-slate-600">
              Submit a support ticket, get help with your booking, or track your existing inquiries.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <span className="rounded-full bg-[#0F2752] px-4 py-1.5 text-xs font-bold text-white shadow-sm">
              We&apos;re here to help! 24×7 Support
            </span>
            <img
              src="/society-feat-6.jpg"
              alt="24x7 Support"
              className="hidden h-20 w-20 rounded-2xl object-contain mix-blend-multiply sm:block"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Raise a Support Ticket */}
          <div className="lg:col-span-7">
            {user ? (
              <form
                onSubmit={handleSubmit}
                className="rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm space-y-4"
              >
                <h2 className="text-lg font-extrabold text-[#0F2752]">Raise a Support Ticket</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Issue Type *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2.5 text-sm text-[#0F2752]"
                    >
                      <option value="DELIVERY">Delivery Issue</option>
                      <option value="PAYMENT">Payment / Refund</option>
                      <option value="QUALITY">Water Quality</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Subject *
                    </label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Delay in delivery, Wrong location"
                      className="w-full rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2.5 text-sm text-[#0F2752]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Describe Your Issue *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Please describe your issue in detail..."
                    className="w-full rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-3 py-2.5 text-sm text-[#0F2752]"
                  />
                </div>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            {createMutation.isPending ? 'Submitting...' : 'Submit Support Ticket'}
          </button>
          {createMutation.isSuccess && (
            <p className="text-xs font-semibold text-emerald-700">
              Ticket submitted! Our Admin Support team can now see &amp; reply to it below.
            </p>
          )}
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
        <div className="mt-6 rounded-2xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#0F2752]">Your Support Tickets &amp; Admin Replies</h2>
            <span className="text-[11px] font-semibold text-slate-500">Auto-updates every 8s</span>
          </div>
          {ticketsRes!.data.map((t) => {
            const tAny = t as unknown as {
              messages?: Array<{
                senderRole: string;
                senderName: string;
                text: string;
                createdAt: string;
              }>;
              resolutionNotes?: string;
            };
            const messages = tAny.messages ?? [];
            const draft = replyDrafts[t.id] ?? '';
            return (
              <div key={t.id} className="rounded-xl border border-[#E5D2A4] bg-white/85 p-4 space-y-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#0F2752]">
                      {t.subject}{' '}
                      <span className="font-mono text-xs font-normal text-slate-500">({t.ticketCode})</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-600">{t.description}</div>
                  </div>
                  <span className="rounded-full bg-[#EFE0B8] px-2.5 py-1 text-[11px] font-bold text-[#0F2752]">
                    {t.status}
                  </span>
                </div>

                {messages.length > 0 ? (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    {messages.map((m, idx) => {
                      const isCustomer = m.senderRole === 'CUSTOMER';
                      return (
                        <div
                          key={`${t.id}-msg-${idx}`}
                          className={`rounded-xl px-3 py-2 text-xs ${
                            isCustomer
                              ? 'ml-6 bg-[#0F2752] text-white'
                              : 'mr-6 border border-emerald-200 bg-emerald-50 text-emerald-950'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] opacity-80">
                            <span className="font-bold">{isCustomer ? 'You' : m.senderName || 'Admin Support'}</span>
                            <span>{new Date(m.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="mt-0.5 leading-relaxed">{m.text}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : tAny.resolutionNotes ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                    <span className="font-bold">Admin Reply: </span>
                    {tAny.resolutionNotes}
                  </div>
                ) : (
                  <p className="text-[11px] italic text-slate-500">
                    Waiting for Admin Support reply...
                  </p>
                )}

                {t.status !== 'CLOSED' && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draft.trim()) return;
                      replyMutation.mutate({ ticketId: t.id, text: draft.trim() });
                    }}
                    className="flex gap-2 pt-1"
                  >
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="Write a reply to Admin Support..."
                      className="flex-1 rounded-lg border border-[#E5D2A4] bg-[#FFFDF7] px-3 py-1.5 text-xs text-[#0F2752] focus:border-[#0F2752] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={replyMutation.isPending || !draft.trim()}
                      className="rounded-lg bg-[#0F2752] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      Send
                    </button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
          </div>

          {/* Right: Need Immediate Help + Quick FAQs */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
              <h3 className="text-lg font-extrabold text-[#0F2752]">Need Immediate Help?</h3>
              <p className="mt-1 text-xs text-slate-600">
                Choose a quick support option to reach us faster.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <a
                  href="https://wa.me/916264601696?text=Hi%20TankerSeva%20Support"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-2xl border border-[#E5D2A4] bg-[#F6E9C8] px-4 py-3 text-xs font-bold text-[#0F2752] transition hover:border-[#0F2752]"
                >
                  <span>Chat on WhatsApp</span>
                  <span className="text-[#0F2752]">→</span>
                </a>
                <a
                  href="tel:+916264601696"
                  className="flex items-center justify-between rounded-2xl border border-[#E5D2A4] bg-[#F6E9C8] px-4 py-3 text-xs font-bold text-[#0F2752] transition hover:border-[#0F2752]"
                >
                  <span>Call Us: +91 6264601696</span>
                  <span className="text-[#0F2752]">→</span>
                </a>
                <a
                  href="mailto:support@tankerseva.in"
                  className="flex items-center justify-between rounded-2xl border border-[#E5D2A4] bg-[#F6E9C8] px-4 py-3 text-xs font-bold text-[#0F2752] transition hover:border-[#0F2752]"
                >
                  <span>Email: support@tankerseva.in</span>
                  <span className="text-[#0F2752]">→</span>
                </a>
              </div>
            </div>

            <div className="rounded-3xl border border-[#E5D2A4] bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#0F2752]">
                  Frequently Asked Questions
                </h3>
                <Link to="/faqs" className="text-xs font-bold text-[#0F2752] hover:underline">
                  View All FAQs →
                </Link>
              </div>
              <div className="mt-4 space-y-2.5 text-xs font-semibold text-slate-700">
                <Link
                  to="/faqs"
                  className="block rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-4 py-3 hover:border-[#0F2752]/40"
                >
                  How can I track my tanker delivery?
                </Link>
                <Link
                  to="/faqs"
                  className="block rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-4 py-3 hover:border-[#0F2752]/40"
                >
                  Can I reschedule or cancel a booking?
                </Link>
                <Link
                  to="/faqs"
                  className="block rounded-xl border border-[#E5D2A4] bg-[#F6E9C8] px-4 py-3 hover:border-[#0F2752]/40"
                >
                  What are the payment options available?
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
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
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-[#FFFDF7] via-[#FDF5DC] to-[#F7E8BE] p-6 text-sm text-slate-600 leading-relaxed whitespace-pre-line">
        {content}
      </div>
    </div>
  );
}
