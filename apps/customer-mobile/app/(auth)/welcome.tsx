import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../../src/theme/colors';

const SLIDES = [
  {
    badge: 'ON-DEMAND WATER DELIVERY',
    title: 'Book Verified Water Tankers in Minutes',
    desc: 'Choose 3 KL, 6 KL (Half / Full), or 10 KL (Half / Full) tankers with instant dispatch or scheduled delivery slots.',
    imageUrl:
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
  },
  {
    badge: 'TRANSPARENT PRICING',
    title: 'Clear City Rates. Zero Gate Haggling.',
    desc: 'See exact base, distance, and GST breakdown upfront. Confirm with advance payment and pay balance at delivery.',
    imageUrl:
      'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?auto=format&fit=crop&w=800&q=80',
  },
  {
    badge: 'LIVE GPS & GATE PIN',
    title: 'Track Your Tanker Live with 4-Digit PIN',
    desc: 'Monitor your assigned driver live on the map and share your permanent 4-digit Gate PIN only on arrival.',
    imageUrl:
      'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=800&q=80',
  },
];

export default function CustomerWelcomeScreen() {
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
      {/* Top Bar: Centered Logo Only + Skip */}
      <View style={styles.topRow}>
        <View style={{ width: 44 }} />
        <Image
          source={require('../../assets/logo.png')}
          style={styles.centerLogo}
          resizeMode="contain"
        />
        <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={10}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      {/* Main Illustration + Onboarding Content */}
      <View style={styles.center}>
        <View style={styles.visualCard}>
          <Image source={{ uri: current.imageUrl }} style={styles.heroImg} resizeMode="cover" />
          <View style={styles.badgePill}>
            <Ionicons name="water" size={13} color={COLORS.primary} />
            <Text style={styles.badge}>{current.badge}</Text>
          </View>
        </View>

        <View style={styles.textCard}>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.desc}>{current.desc}</Text>
        </View>

        <View style={styles.dots}>
          {SLIDES.map((_, idx) => (
            <View key={idx} style={[styles.dot, idx === step && styles.dotActive]} />
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <Pressable style={styles.primaryBtn} onPress={handleNext}>
          <Text style={styles.primaryBtnText}>
            {step === SLIDES.length - 1 ? 'Get Started →' : 'Next →'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF', justifyContent: 'space-between', padding: 20 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
  },
  centerLogo: { width: 148, height: 42 },
  skip: { fontSize: 14, fontWeight: '800', color: COLORS.primary, width: 44, textAlign: 'right' },
  center: { flex: 1, justifyContent: 'center', gap: 16 },
  visualCard: {
    height: 215,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#F2FAFD',
    borderWidth: 1,
    borderColor: '#D9E8EF',
    position: 'relative',
  },
  heroImg: { width: '100%', height: '100%' },
  badgePill: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badge: { fontSize: 10, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.6 },
  textCard: {
    backgroundColor: '#F2FAFD',
    borderWidth: 1,
    borderColor: '#D9E8EF',
    borderRadius: 22,
    padding: 20,
  },
  title: { fontSize: 22, fontWeight: '900', color: '#123456', lineHeight: 29 },
  desc: { fontSize: 14, color: '#64748B', marginTop: 8, lineHeight: 21 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D9E8EF' },
  dotActive: { width: 26, backgroundColor: COLORS.primary },
  footer: { paddingBottom: 8 },
  primaryBtn: {
    backgroundColor: COLORS.teal,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
});
