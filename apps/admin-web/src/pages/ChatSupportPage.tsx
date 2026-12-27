import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import {
  HelpCircle,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { PageHeader } from '../components/AdminUi';
import { adminHttpClient, adminTokenStorage, API_BASE_URL } from '../services/api';

interface ChatMessage {
  senderRole: string;
  senderName: string;
  text: string;
  createdAt: string;
}

interface SupportChatThread {
  id: string;
  userId: string;
  customerCode?: string;
  userName: string;
  userMobile: string;
  messages: ChatMessage[];
  lastMessageText?: string;
  lastMessageAt: string;
  unreadByAdminCount: number;
}

interface SupportFaqItem {
  id: string;
  question: string;
  answer: string;
}

export function ChatSupportPage() {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [replyText, setReplyText] = useState('');
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [faqDrafts, setFaqDrafts] = useState<SupportFaqItem[]>([]);
  const [newQ, setNewQ] = useState('');
  const [newA, setNewA] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: threadsRes, refetch: refetchChats } = useQuery({
    queryKey: ['admin-support-chats'],
    queryFn: async () =>
      (await adminHttpClient.get<SupportChatThread[]>('/engagement/support/chats')).data,
  });

  const { data: faqsRes, refetch: refetchFaqs } = useQuery({
    queryKey: ['admin-support-faqs'],
    queryFn: async () =>
      (await adminHttpClient.get<SupportFaqItem[]>('/engagement/support/faqs')).data,
  });

  const threads = Array.isArray(threadsRes) ? threadsRes : [];
  const faqs = Array.isArray(faqsRes) ? faqsRes : [];

  useEffect(() => {
    if (!selectedUserId && threads.length > 0) {
      setSelectedUserId(threads[0].userId);
    }
  }, [threads, selectedUserId]);

  useEffect(() => {
    const token = adminTokenStorage.getAccessToken();
    if (!token) return;
    const socketUrl = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
    const sock: Socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    sock.on('support:chat_message', () => {
      void refetchChats();
    });
    return () => {
      sock.disconnect();
    };
  }, [refetchChats]);

  const activeThread = threads.find((t) => t.userId === selectedUserId) ?? null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, selectedUserId]);

  const sendReplyMutation = useMutation({
    mutationFn: ({ userId, text }: { userId: string; text: string }) =>
      adminHttpClient.post<SupportChatThread>(`/engagement/support/chats/${userId}/reply`, {
        text,
      }),
    onSuccess: () => {
      setReplyText('');
      void queryClient.invalidateQueries({ queryKey: ['admin-support-chats'] });
    },
  });

  const saveFaqsMutation = useMutation({
    mutationFn: (items: SupportFaqItem[]) =>
      adminHttpClient.put<SupportFaqItem[]>('/engagement/support/faqs', { faqs: items }),
    onSuccess: () => {
      setFaqModalOpen(false);
      void refetchFaqs();
    },
  });

  const filtered = threads.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.userName.toLowerCase().includes(q) ||
      (t.customerCode ?? '').toLowerCase().includes(q) ||
      t.userMobile.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Chat Support"
        subtitle="Real-time Socket.IO customer chat inbox & dynamic Quick FAQ Q&A."
        icon={MessageSquare}
        breadcrumb="Chat Support"
        actions={
          <button
            type="button"
            onClick={() => {
              setFaqDrafts(faqs);
              setFaqModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#123456] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95"
          >
            <HelpCircle className="h-4 w-4" /> Manage Dynamic Q&amp;A ({faqs.length})
          </button>
        }
      />

      <div className="grid h-[70vh] min-h-[480px] overflow-hidden rounded-2xl border border-[#DCE6E2] bg-white shadow-sm lg:grid-cols-12">
        {/* Left: Customer Threads List */}
        <div className="flex flex-col border-b border-[#E2EAE6] lg:col-span-4 lg:border-b-0 lg:border-r">
          <div className="border-b border-[#EEF3F0] p-3">
            <div className="flex items-center gap-2 rounded-xl border border-[#DCE6E2] bg-[#F8FAFC] px-3 py-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user name, TS ID, mobile..."
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No customer chats yet.
              </div>
            ) : (
              filtered.map((t) => {
                const active = t.userId === selectedUserId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedUserId(t.userId)}
                    className={`flex w-full items-start gap-3 p-3.5 text-left transition ${
                      active ? 'bg-[#EAF4FF]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#123456] text-white">
                      <User className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-extrabold text-[#0F172A]">
                          {t.userName}
                        </span>
                        {t.unreadByAdminCount > 0 && (
                          <span className="rounded-full bg-[#16A34A] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            {t.unreadByAdminCount}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] font-bold text-[#123456]">
                        {t.customerCode || `UID:${t.userId.slice(-6).toUpperCase()}`} · {t.userMobile}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-slate-500">
                        {t.lastMessageText || 'No messages yet'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Chat Conversation */}
        <div className="flex flex-col lg:col-span-8">
          {!activeThread ? (
            <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
              Select a customer conversation to reply in real time.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-[#EEF3F0] bg-[#F8FAFC] px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#123456] text-white">
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0F172A]">
                        {activeThread.userName}
                      </span>
                      <span className="rounded-md bg-[#EAF4FF] px-2 py-0.5 font-mono text-[10px] font-extrabold text-[#123456]">
                        {activeThread.customerCode || activeThread.userId.slice(-8).toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{activeThread.userMobile}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[10px] font-bold text-[#15803D]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" /> Socket.IO Live
                </span>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F4F8F6] p-4">
                {activeThread.messages.map((m, idx) => {
                  const isCustomer = m.senderRole === 'CUSTOMER';
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col ${isCustomer ? 'items-start' : 'items-end'}`}
                    >
                      <div
                        className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${
                          isCustomer
                            ? 'rounded-bl-sm bg-white text-[#0F172A]'
                            : 'rounded-br-sm bg-[#123456] text-white'
                        }`}
                      >
                        <div className="mb-0.5 text-[10px] font-bold opacity-70">
                          {isCustomer ? activeThread.userName : m.senderName}
                        </div>
                        <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                      </div>
                      <span className="mt-0.5 px-1 text-[10px] text-slate-400">
                        {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!replyText.trim() || sendReplyMutation.isPending) return;
                  sendReplyMutation.mutate({
                    userId: activeThread.userId,
                    text: replyText.trim(),
                  });
                }}
                className="flex items-center gap-2 border-t border-[#EEF3F0] bg-white p-3"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type a live reply..."
                  className="flex-1 rounded-full border border-[#DCE6E2] bg-[#F8FAFC] px-4 py-2.5 text-xs outline-none focus:border-[#123456]"
                />
                <button
                  type="submit"
                  disabled={sendReplyMutation.isPending || !replyText.trim()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#123456] px-4 text-xs font-bold text-white hover:opacity-95 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Dynamic Quick FAQ Q&A Modal */}
      {faqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02261C]/50 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#DCE6E2] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EEF3F0] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  Dynamic Support Q&amp;A (Auto-Reply Chips)
                </h3>
                <p className="text-xs text-slate-500">
                  Customers see these questions inside Chat Support for instant answers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFaqModalOpen(false)}
                className="rounded-lg bg-slate-100 p-1.5 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {faqDrafts.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E2EAE6] bg-[#F8FAFC] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={item.question}
                      onChange={(e) => {
                        const copy = [...faqDrafts];
                        copy[idx] = { ...copy[idx], question: e.target.value };
                        setFaqDrafts(copy);
                      }}
                      className="flex-1 rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setFaqDrafts(faqDrafts.filter((_, i) => i !== idx))}
                      className="rounded-lg bg-red-50 p-1.5 text-red-600 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={item.answer}
                    onChange={(e) => {
                      const copy = [...faqDrafts];
                      copy[idx] = { ...copy[idx], answer: e.target.value };
                      setFaqDrafts(copy);
                    }}
                    className="w-full rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl border border-dashed border-[#123456]/40 bg-[#EAF4FF]/40 p-3 space-y-2">
              <p className="text-xs font-extrabold text-[#123456]">+ Add New Q&amp;A</p>
              <input
                placeholder="Question (e.g. How do I cancel my booking?)"
                value={newQ}
                onChange={(e) => setNewQ(e.target.value)}
                className="w-full rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Answer..."
                value={newA}
                onChange={(e) => setNewA(e.target.value)}
                className="w-full rounded-lg border border-[#DCE6E2] bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if (newQ.trim().length < 3 || newA.trim().length < 3) return;
                  setFaqDrafts([
                    ...faqDrafts,
                    { id: `faq-${Date.now()}`, question: newQ.trim(), answer: newA.trim() },
                  ]);
                  setNewQ('');
                  setNewA('');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#123456] px-3 py-1.5 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Question
              </button>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFaqModalOpen(false)}
                className="rounded-xl border border-[#DCE6E2] px-4 py-2 text-xs font-bold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saveFaqsMutation.isPending}
                onClick={() => saveFaqsMutation.mutate(faqDrafts)}
                className="rounded-xl bg-[#064E3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#053E2F]"
              >
                {saveFaqsMutation.isPending ? 'Saving...' : 'Save Q&A'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
