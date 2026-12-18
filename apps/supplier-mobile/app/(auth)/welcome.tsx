import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';

const SLIDES = [
  {
    badge: 'BECOME A TANKERSEVA PARTNER',
    title: 'Water Supply,\nPartnered With You',
    desc: 'Receive pre-confirmed tanker booking opportunities from homes, societies, and businesses in your active zones.',
    image: require('../../assets/spl1.png'),
  },
  {
    badge: 'MANAGE TANKERS & DRIVERS',
    title: 'Fleet & Driver Control\nin One App',
    desc: 'Manage single or multiple tankers, assign drivers cleanly, and monitor live delivery progress.',
    image: require('../../assets/spl2.png'),
  },
  {
    badge: 'GROW YOUR EARNINGS',
    title: 'Transparent Payouts\n& Bulk Contracts',
    desc: 'Track daily earnings, cash/UPI collections, bank settlements, and high-value B2B contract opportunities.',
    image: require('../../assets/spl3.png'),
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
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <View>
            <Text style={styles.brand}>TankerSeva</Text>
            <Text style={styles.brandSub}>PARTNER APP</Text>
          </View>
        </View>
        <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={10}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>

      <View style={styles.center}>
        <View style={styles.imageWrap}>
          <Image source={current.image} style={styles.heroImage} resizeMode="contain" />
        </View>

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
            {step === SLIDES.length - 1 ? 'Get Started →' : 'Next →'}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 20,
    paddingBottom: 16,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  brand: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.navy,
  },
  brandSub: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: 1,
  },
  skip: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.muted,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    gap: 18,
  },
  imageWrap: {
    height: 230,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 24,
    padding: 12,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroCard: {
    gap: 8,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.navy,
    lineHeight: 32,
  },
  desc: {
    fontSize: 14,
    color: COLORS.muted,
    lineHeight: 20,
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 24,
    backgroundColor: COLORS.primary,
  },
  footer: {
    paddingTop: 8,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: COLORS.surface,
    fontSize: 16,
    fontWeight: '700',
  },
});
