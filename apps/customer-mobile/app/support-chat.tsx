import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { io } from 'socket.io-client';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  customerHttpClient,
  mobileTokenStorage,
  SOCKET_URL,
} from '../src/services/api';
import { useCustomerAuthStore } from '../src/store/authStore';

interface ChatMessage {
  senderRole: string;
  senderName: string;
  text: string;
  createdAt: string;
}

interface SupportFaqItem {
  id: string;
  question: string;
  answer: string;
}

interface ChatMeResponse {
  thread: {
    id: string;
    userId: string;
    customerCode?: string;
    userName: string;
    messages: ChatMessage[];
  };
  faqs: SupportFaqItem[];
}

export default function CustomerSupportChatScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useCustomerAuthStore((s) => s.user);
  const [messageText, setMessageText] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['mobile-support-chat-me'],
    queryFn: async () =>
      (await customerHttpClient.get<ChatMeResponse>('/engagement/support/chat/me')).data,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!user) return;
    let active = true;
    let sock: ReturnType<typeof io> | null = null;
    void (async () => {
      const token = await mobileTokenStorage.getAccessToken();
      if (!active || !token) return;
      sock = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      sock.on('support:chat_message', () => {
        void refetch();
      });
    })();
    return () => {
      active = false;
      sock?.disconnect();
    };
  }, [user, refetch]);

  const sendMutation = useMutation({
    mutationFn: ({ text, faqId }: { text: string; faqId?: string }) =>
      customerHttpClient.post<ChatMeResponse['thread']>('/engagement/support/chat/me/message', { text, faqId }),
    onSuccess: async (res) => {
      setMessageText('');
      if (res?.data) {
        queryClient.setQueryData<ChatMeResponse>(['mobile-support-chat-me'], (old) => ({
          thread: res.data,
          faqs: old?.faqs ?? [],
        }));
      }
      await queryClient.invalidateQueries({ queryKey: ['mobile-support-chat-me'] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to send message. Please try again.';
      Alert.alert('Support Chat', msg);
    },
  });

  const messages = data?.thread?.messages ?? [];
  const faqs = data?.faqs ?? [];

  useEffect(() => {
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 100);
    return () => clearTimeout(t);
  }, [messages.length]);

  const handleSend = (overrideText?: string, faqId?: string) => {
    const txt = (overrideText ?? messageText).trim();
    if (!txt || sendMutation.isPending) return;
    if (!user) {
      Alert.alert('Login Required', 'Please login first to chat with TankerSeva Support.');
      return;
    }
    sendMutation.mutate({ text: txt, faqId });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      {/* Chat Header matching Reference */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#123456" />
        </Pressable>
        <View style={styles.avatar}>
          <Ionicons name="headset" size={20} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerName}>TankerSeva Support</Text>
          <View style={styles.onlineRow}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlineTxt}>Online</Text>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.chatBody}
          contentContainerStyle={styles.chatContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.todayPill}>
            <Text style={styles.todayTxt}>Today</Text>
          </View>

          {isLoading ? (
            <ActivityIndicator size="small" color="#123456" style={{ marginTop: 24 }} />
          ) : messages.length === 0 ? (
            <View style={styles.bubbleLeftWrap}>
              <View style={styles.bubbleLeft}>
                <Text style={styles.bubbleLeftTxt}>
                  Hi {user?.name || 'there'}! How can we help you today? Pick a quick question below or type your message.
                </Text>
              </View>
            </View>
          ) : (
            messages.map((m, idx) => {
              const isMe = m.senderRole === 'CUSTOMER';
              const timeStr = new Date(m.createdAt).toLocaleTimeString('en-IN', {
                hour: 'numeric',
                minute: '2-digit',
              });
              return (
                <View
                  key={idx}
                  style={isMe ? styles.bubbleRightWrap : styles.bubbleLeftWrap}
                >
                  <View style={isMe ? styles.bubbleRight : styles.bubbleLeft}>
                    <Text style={isMe ? styles.bubbleRightTxt : styles.bubbleLeftTxt}>
                      {m.text}
                    </Text>
                  </View>
                  <Text style={styles.timeTxt}>{timeStr}</Text>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* Dynamic Quick Q&A Chips from Admin Panel */}
        {faqs.length > 0 && (
          <View style={styles.faqStripWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.faqStrip}
            >
              {faqs.map((f) => (
                <Pressable
                  key={f.id}
                  style={styles.faqChip}
                  onPress={() => handleSend(f.question, f.id)}
                >
                  <Text style={styles.faqChipTxt} numberOfLines={1}>
                    {f.question}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Bottom Message Input Bar */}
        <View style={styles.inputBar}>
          <TextInput
            value={messageText}
            onChangeText={setMessageText}
            placeholder="Message"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            multiline
            maxLength={1000}
          />
          <Pressable
            onPress={() => handleSend()}
            disabled={!messageText.trim() || sendMutation.isPending}
            style={[
              styles.sendBtn,
              (!messageText.trim() || sendMutation.isPending) && { opacity: 0.45 },
            ]}
          >
            {sendMutation.isPending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="send" size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#123456',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#16A34A' },
  onlineTxt: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  chatBody: { flex: 1, backgroundColor: '#FFFFFF' },
  chatContent: { padding: 14, gap: 10, paddingBottom: 18 },
  todayPill: {
    alignSelf: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 6,
  },
  todayTxt: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  bubbleLeftWrap: { alignItems: 'flex-start', maxWidth: '82%' },
  bubbleRightWrap: { alignItems: 'flex-end', alignSelf: 'flex-end', maxWidth: '82%' },
  bubbleLeft: {
    backgroundColor: '#F1F5F9',
    borderRadius: 18,
    borderBottomLeftRadius: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleRight: {
    backgroundColor: '#123456',
    borderRadius: 18,
    borderBottomRightRadius: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleLeftTxt: { fontSize: 13.5, lineHeight: 19, color: '#0F172A' },
  bubbleRightTxt: { fontSize: 13.5, lineHeight: 19, color: '#FFFFFF' },
  timeTxt: { fontSize: 10, color: '#94A3B8', marginTop: 3, paddingHorizontal: 4 },
  faqStripWrap: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
    paddingVertical: 8,
  },
  faqStrip: { paddingHorizontal: 12, gap: 8 },
  faqChip: {
    backgroundColor: '#EAF4FF',
    borderWidth: 1,
    borderColor: '#123456',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    maxWidth: 240,
  },
  faqChipTxt: { fontSize: 11.5, fontWeight: '700', color: '#123456' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#123456',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
