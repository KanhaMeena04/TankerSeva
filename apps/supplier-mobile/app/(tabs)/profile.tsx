import { useRouter } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupplierAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

const LEGAL_URLS = {
  privacy: 'https://www.4oclocktechnologies.in/tankerseva/privacy',
  terms: 'https://www.4oclocktechnologies.in/tankerseva/terms',
  deleteAccount: 'https://www.4oclocktechnologies.in/tankerseva/delete-account',
  support: 'https://www.4oclocktechnologies.in/tankerseva',
};

export default function SupplierProfileScreen() {
  const router = useRouter();
  const user = useSupplierAuthStore((s) => s.user);
  const logout = useSupplierAuthStore((s) => s.logout);

  const initials = (user?.name ?? 'P')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const openUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Unable to open link', url);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout from TankerSeva Partner?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const menuItems = [
    { label: 'Onboarding & KYC Status', sub: 'View verification & documents', onPress: () => router.push('/(auth)/onboarding') },
    { label: 'Manage Tankers (Fleet)', sub: 'Add, edit & check tanker availability', onPress: () => router.push('/(tabs)/fleet') },
    { label: 'Driver Management', sub: 'Add drivers & assign tankers', onPress: () => router.push('/drivers') },
    { label: 'Earnings & Wallet', sub: 'Balance, cash-in-hand & payouts', onPress: () => router.push('/(tabs)/wallet') },
    { label: 'Bookings & History', sub: 'Active, scheduled & completed trips', onPress: () => router.push('/(tabs)/bookings') },
    { label: 'Partner Subscription Plan', sub: 'Basic, Growth & Enterprise plans', onPress: () => router.push('/subscription') },
    { label: 'Help & Support', sub: 'Official TankerSeva support portal', onPress: () => openUrl(LEGAL_URLS.support) },
    { label: 'Privacy Policy', sub: '4oclocktechnologies.in/tankerseva/privacy', onPress: () => openUrl(LEGAL_URLS.privacy) },
    { label: 'Terms & Conditions', sub: '4oclocktechnologies.in/tankerseva/terms', onPress: () => openUrl(LEGAL_URLS.terms) },
    { label: 'Account & Data Deletion', sub: 'Request account removal', onPress: () => openUrl(LEGAL_URLS.deleteAccount) },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.name ?? 'TankerSeva Partner'}</Text>
            <Text style={styles.mobile}>{user?.mobile ?? ''}</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{user?.role ?? 'SUPPLIER_OWNER'}</Text>
            </View>
          </View>
        </View>

        <View style={styles.menuCard}>
          {menuItems.map((item, idx) => (
            <Pressable
              key={item.label}
              style={[styles.menuRow, idx < menuItems.length - 1 && styles.menuBorder]}
              onPress={item.onPress}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.sub}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Logout</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  headerCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 20,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.surface },
  mobile: { fontSize: 13, color: COLORS.sand, marginTop: 2 },
  badge: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.surface },
  menuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  menuBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  menuLabel: { fontSize: 15, fontWeight: '700', color: COLORS.navy },
  menuSub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  chevron: { fontSize: 20, color: COLORS.muted, fontWeight: '600' },
  logoutBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutText: { fontSize: 15, fontWeight: '700', color: COLORS.danger },
});
