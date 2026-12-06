import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Image, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../../src/theme/colors';

const SLIDES = [
  {
    badge: 'PARTNER WITH TANKERSEVA',
    title: 'More Trips Near Your Base. Less Idle Time.',
    desc: 'Receive pre-confirmed bookings from homes and housing societies in your active zones with real-time order alerts.',
  },
  {
    badge: 'FLEET & DRIVER CONTROL',
    title: 'Duty ON/OFF Toggle & One Trip Per Driver',
    desc: 'Go online or offline anytime. Assign your tankers and drivers cleanly with dedicated Driver Mode navigation.',
  },
  {
    badge: 'DAILY 9 PM PAYOUTS',
    title: 'Automated Bank Settlements & Cash Tracking',
    desc: 'Track online advance, gate UPI/cash collections, and daily 9 PM bank settlements directly inside your wallet.',
  },
];

export default function SupplierWelcomeScreen() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const current = SLIDES[step];

  const handleNext = () => {
    if (step < SLIDES.length - 1) {
      setStep((s) => s + 1);
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.topRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image
            source={require('../../assets/logo.png')}
            style={{ width: 38, height: 38, borderRadius: 10 }}
            resizeMode="contain"
          />
          <Text style={styles.brand}>TankerSeva Partner</Text>
        </View>
        <Pressable onPress={() => router.replace('/(auth)/login')}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.center}>
        <View style={styles.heroCard}>
          <Text style={styles.badge}>{current.badge}</Text>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.desc}>{current.desc}</Text>
        </View>

        <View style={styles.dots}>
          {SLIDES.map((_, idx) => (
            <View
              key={idx}
              style={[styles.dot, idx === step && styles.dotActive]}
            />
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <Pressable style={styles.primaryBtn} onPress={handleNext}>
          <Text style={styles.primaryBtnText}>
            {step === SLIDES.length - 1 ? 'Login or Register Partner' : 'Next'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.primary, justifyContent: 'space-between', padding: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12 },
  brand: { fontSize: 22, fontWeight: '900', color: '#FFFFFF' },
  skip: { fontSize: 14, fontWeight: '700', color: COLORS.sand },
  center: { flex: 1, justifyContent: 'center' },
  heroCard: {
    backgroundColor: 'rgba(227, 220, 210, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(227, 220, 210, 0.25)',
    borderRadius: 24,
    padding: 28,
  },
  badge: { fontSize: 11, fontWeight: '800', color: COLORS.secondary, letterSpacing: 1.2 },
  title: { fontSize: 26, fontWeight: '900', color: '#FFFFFF', marginTop: 12, lineHeight: 33 },
  desc: { fontSize: 15, color: COLORS.sand, marginTop: 14, lineHeight: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 28 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(227, 220, 210, 0.3)' },
  dotActive: { width: 24, backgroundColor: COLORS.secondary },
  footer: { paddingBottom: 12 },
  primaryBtn: {
    backgroundColor: COLORS.secondary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
});
