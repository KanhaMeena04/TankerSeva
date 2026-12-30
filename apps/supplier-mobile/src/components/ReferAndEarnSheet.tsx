import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supplierApi } from '../services/api';
import { COLORS } from '../theme/colors';

const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.partner';

interface ReferAndEarnSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function ReferAndEarnSheet({ visible, onClose }: ReferAndEarnSheetProps) {
  const [copied, setCopied] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['supplier-referral-summary'],
    queryFn: () => supplierApi.suppliers.getReferralSummary(),
    enabled: visible,
  });

  const info = data?.data;
  const code = info?.referralCode ?? '';
  const referrerRs = Math.round((info?.referrerRewardMinor ?? 50000) / 100);
  const refereeRs = Math.round((info?.refereeRewardMinor ?? 25000) / 100);
  const count = info?.referralCount ?? 0;
  const earnedRs = Math.round((info?.referralEarningsMinor ?? 0) / 100);
  const appLink = info?.playStoreUrl || PLAY_STORE_URL;
  const referrals = info?.referrals ?? [];

  const infoAny = info as (typeof info & { shareMessage?: string; posterUrl?: string }) | undefined;
  const customTpl = infoAny?.shareMessage?.trim();
  const posterUrl = infoAny?.posterUrl?.trim();

  const defaultShareMessage = [
    `Hey! 👋`,
    `I'm using TankerSeva Partner App to manage water tankers & get daily bookings. Join now!`,
    ``,
    `🎁 You'll Get Assured ₹${refereeRs} Welcome Bonus in your Wallet!`,
    `• I also earn ₹${referrerRs} when you complete onboarding.`,
    ``,
    `⚡ How to get it:`,
    `• Download the app: ${appLink}`,
    `• Enter my referral code during Create Profile: ${code}`,
    `• Bonus is credited directly to your wallet! 💰`,
  ].join('\n');

  const resolvedBaseMsg = customTpl
    ? customTpl
        .replace(/\{code\}/g, code)
        .replace(/\{reward\}/g, String(refereeRs))
        .replace(/\{url\}/g, appLink)
    : defaultShareMessage;
  const shareMessage = posterUrl ? `${resolvedBaseMsg}\n\n🖼️ ${posterUrl}` : resolvedBaseMsg;

  const handleCopy = async () => {
    if (!code) return;
    try {
      const nav = (globalThis as { navigator?: { clipboard?: { writeText: (s: string) => Promise<void> } } }).navigator;
      if (Platform.OS === 'web' && nav?.clipboard) {
        await nav.clipboard.writeText(code);
      } else {
        await Share.share({ message: code });
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShareWhatsApp = () => {
    if (!code) return;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;
    void Linking.openURL(waUrl).catch(() => void Share.share({ message: shareMessage }));
  };

  const handleGenericShare = () => {
    if (!code) return;
    void Share.share({ message: shareMessage });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>Refer &amp; Win</Text>
              <Text style={styles.headerSub}>Invite tanker owners &amp; earn wallet cashback</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.navy} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* Hero Reward Card */}
            <View style={styles.heroCard}>
              <Image
                source={require('../../assets/REFER.jpg')}
                style={styles.heroReferImg}
                resizeMode="cover"
              />
              <Text style={styles.heroSubTop}>Invite friends &amp; win assured</Text>
              <Text style={styles.heroAmount}>₹{referrerRs} Cashback</Text>
              <Text style={styles.heroHint}>
                Your friend also gets ₹{refereeRs} directly in their TankerSeva wallet!
              </Text>

              {/* Unique Referral Code Box */}
              <Pressable
                style={styles.codeBox}
                onPress={() => (isError ? void refetch() : void handleCopy())}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.codeLabel}>YOUR UNIQUE REFERRAL CODE</Text>
                  <Text style={styles.codeValue}>
                    {isLoading
                      ? 'Generating...'
                      : isError || !code
                      ? 'Tap to retry'
                      : code}
                  </Text>
                </View>
                <View style={[styles.copyPill, !code && { opacity: 0.6 }]}>
                  <Ionicons
                    name={isError ? 'refresh' : copied ? 'checkmark' : 'copy-outline'}
                    size={15}
                    color="#FFFFFF"
                  />
                  <Text style={styles.copyPillText}>
                    {isError ? 'Retry' : copied ? 'Copied' : 'Copy'}
                  </Text>
                </View>
              </Pressable>

              {/* Share Buttons */}
              <View style={styles.shareRow}>
                <TouchableOpacity
                  style={[styles.waBtn, !code && { opacity: 0.5 }]}
                  disabled={!code}
                  activeOpacity={0.88}
                  onPress={handleShareWhatsApp}
                >
                  <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
                  <Text style={styles.waBtnText}>Refer via WhatsApp</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.shareIconBtn, !code && { opacity: 0.5 }]}
                  disabled={!code}
                  activeOpacity={0.85}
                  onPress={handleGenericShare}
                >
                  <Ionicons name="share-social-outline" size={20} color={COLORS.navy} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Live Referral Stats */}
            <View style={styles.statsCard}>
              <View style={styles.statCol}>
                <Text style={styles.statNum}>{count}</Text>
                <Text style={styles.statLabel}>Partners Joined</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <Text style={styles.statNum}>₹{earnedRs.toLocaleString('en-IN')}</Text>
                <Text style={styles.statLabel}>Total Earned</Text>
              </View>
            </View>

            {/* How It Works */}
            <View style={styles.howCard}>
              <Text style={styles.sectionCap}>HOW IT WORKS</Text>
              <View style={styles.howRow}>
                <View style={styles.howStep}>
                  <View style={styles.howIcon}>
                    <Ionicons name="people-outline" size={22} color={COLORS.navy} />
                  </View>
                  <Text style={styles.howText}>Invite your tanker friend</Text>
                </View>
                <View style={styles.howLine} />
                <View style={styles.howStep}>
                  <View style={styles.howIcon}>
                    <MaterialCommunityIcons name="account-check-outline" size={22} color={COLORS.navy} />
                  </View>
                  <Text style={styles.howText}>They join using your code</Text>
                </View>
                <View style={styles.howLine} />
                <View style={styles.howStep}>
                  <View style={[styles.howIcon, { backgroundColor: '#FDF4D1' }]}>
                    <Ionicons name="wallet-outline" size={22} color={COLORS.navy} />
                  </View>
                  <Text style={styles.howText}>Both get wallet cashback</Text>
                </View>
              </View>
            </View>

            {/* Referred Friends List */}
            {referrals.length > 0 ? (
              <View style={styles.listCard}>
                <Text style={styles.sectionCap}>REFERRED PARTNERS ({referrals.length})</Text>
                {referrals.map((r) => (
                  <View key={r.id} style={styles.refRow}>
                    <View style={styles.refAvatar}>
                      <Text style={styles.refAvatarText}>
                        {(r.ownerName || 'P').slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.refName}>{r.ownerName}</Text>
                      <Text style={styles.refBiz}>{r.businessName}</Text>
                    </View>
                    <View style={styles.refBadge}>
                      <Text style={styles.refBadgeText}>+₹{referrerRs}</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#D0DCE7',
    maxHeight: '90%',
    paddingBottom: 16,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E6EEF5',
    gap: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: '900', color: COLORS.navy },
  headerSub: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F5F7FA',
    borderWidth: 1,
    borderColor: '#D0DCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 32, gap: 12 },

  heroCard: {
    backgroundColor: '#FDF8E1',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8C65B',
    padding: 18,
    alignItems: 'center',
  },
  heroReferImg: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    marginBottom: 10,
  },
  giftCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E8C65B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroSubTop: { fontSize: 13.5, fontWeight: '700', color: COLORS.navy },
  heroAmount: { fontSize: 28, fontWeight: '900', color: COLORS.navy, marginTop: 2 },
  heroHint: {
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  codeBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.4,
    borderStyle: 'dashed',
    borderColor: COLORS.navy,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 14,
  },
  codeLabel: { fontSize: 10, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6 },
  codeValue: { fontSize: 18, fontWeight: '900', color: COLORS.navy, letterSpacing: 1.2, marginTop: 1 },
  copyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.navy,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  copyPillText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  shareRow: { flexDirection: 'row', gap: 10, width: '100%' },
  waBtn: {
    flex: 1,
    height: 48,
    borderRadius: 999,
    backgroundColor: COLORS.navy,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  waBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' },
  shareIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#D0DCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },

  statsCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D0DCE7',
    paddingVertical: 14,
  },
  statCol: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: '#E6EEF5' },
  statNum: { fontSize: 20, fontWeight: '900', color: COLORS.navy },
  statLabel: { fontSize: 11.5, color: COLORS.muted, fontWeight: '600', marginTop: 2 },

  howCard: {
    backgroundColor: '#F5F7FA',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D0DCE7',
    padding: 15,
  },
  sectionCap: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.muted,
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  howRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  howStep: { flex: 1, alignItems: 'center', gap: 6 },
  howIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D0DCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  howLine: { width: 14, height: 1.5, backgroundColor: '#CBD5E1', marginTop: 22 },
  howText: { fontSize: 11, fontWeight: '600', color: COLORS.navy, textAlign: 'center', lineHeight: 15 },

  listCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D0DCE7',
    padding: 14,
  },
  refRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  refAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EDF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refAvatarText: { fontSize: 12.5, fontWeight: '800', color: COLORS.navy },
  refName: { fontSize: 13.5, fontWeight: '700', color: COLORS.navy },
  refBiz: { fontSize: 11.5, color: COLORS.muted },
  refBadge: {
    backgroundColor: '#FDF4D1',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  refBadgeText: { fontSize: 11.5, fontWeight: '800', color: COLORS.navy },
});
