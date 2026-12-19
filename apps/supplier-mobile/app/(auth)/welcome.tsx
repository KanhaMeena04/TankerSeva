import React, { useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { COLORS } from '../../src/theme/colors';

type FeatureKind =
  | 'calendar-check'
  | 'location'
  | 'bolt'
  | 'toggle'
  | 'driver-wheel'
  | 'route-pins'
  | 'wallet'
  | 'calendar'
  | 'cash-tilt';

interface SlideFeature {
  kind: FeatureKind;
  label: string;
}

interface SlideItem {
  key: string;
  image: number;
  badgeText: string;
  badgeUppercase?: boolean;
  badgeIcon?: boolean;
  tankerWordColor: string;
  titleGreen: string;
  titleBreakAfterGreen?: boolean;
  titleDark: string;
  description: string;
  ctaLabel: string;
  features: SlideFeature[];
}

const SLIDES: SlideItem[] = [
  {
    key: 'trips',
    image: require('../../assets/onboard-hero-1.jpg'),
    badgeText: 'Grow Your Tanker Business',
    badgeIcon: true,
    tankerWordColor: COLORS.navy,
    titleGreen: 'More Trips ',
    titleDark: 'Near Your\nBase. Less Idle Time.',
    description:
      'Receive pre-confirmed bookings from homes and housing societies in your active zones with real-time order alerts.',
    ctaLabel: 'Next',
    features: [
      { kind: 'calendar-check', label: 'Pre-Confirmed\nBookings' },
      { kind: 'location', label: 'Nearby\nOpportunities' },
      { kind: 'bolt', label: 'Real-Time\nAlerts' },
    ],
  },
  {
    key: 'operations',
    image: require('../../assets/onboard-hero-2.jpg'),
    badgeText: 'MANAGE YOUR OPERATIONS',
    badgeUppercase: true,
    tankerWordColor: COLORS.primary,
    titleGreen: 'Duty ON/OFF ',
    titleDark: 'Toggle &\nOne Trip Per Driver',
    description:
      'Go online or offline anytime. Assign your tankers and drivers cleanly with dedicated Driver Mode navigation.',
    ctaLabel: 'Next',
    features: [
      { kind: 'toggle', label: 'Duty\nON/OFF' },
      { kind: 'driver-wheel', label: 'Driver\nAssignment' },
      { kind: 'route-pins', label: 'One Trip\nPer Driver' },
    ],
  },
  {
    key: 'payouts',
    image: require('../../assets/onboard-hero-3.jpg'),
    badgeText: 'DAILY & EASY PAYOUTS',
    badgeUppercase: true,
    tankerWordColor: COLORS.primary,
    titleGreen: 'Automated Bank',
    titleBreakAfterGreen: true,
    titleDark: 'Settlements & Cash\nTracking',
    description:
      'Track online advance, gate UPI/cash collections, and daily 9 PM bank settlements directly inside your wallet.',
    ctaLabel: 'Login or Register Partner',
    features: [
      { kind: 'wallet', label: 'Track\nAdvance (UPI)' },
      { kind: 'calendar', label: 'Daily\nSettlement\n(9 PM)' },
      { kind: 'cash-tilt', label: 'Cash\nCollection\nTracking' },
    ],
  },
];

const THEME = {
  white: COLORS.surface,
  forest: COLORS.primary,
  forestDark: COLORS.navy,
  brandOrange: COLORS.teal,
  ink: COLORS.text,
  body: COLORS.muted,
  pillBg: COLORS.sand,
  pillBorder: COLORS.border,
  iconBg: COLORS.sand,
  divider: COLORS.border,
  dotInactive: COLORS.border,
  badgeInk: COLORS.navy,
} as const;

function FeatureIcon({ kind }: { kind: FeatureKind }) {
  switch (kind) {
    case 'calendar-check':
      return (
        <MaterialCommunityIcons
          name="calendar-check-outline"
          size={26}
          color={THEME.forest}
        />
      );
    case 'location':
      return (
        <Ionicons name="location-outline" size={26} color={THEME.forest} />
      );
    case 'bolt':
      return <Ionicons name="flash-outline" size={26} color={THEME.forest} />;
    case 'toggle':
      return (
        <View style={styles.miniToggleTrack}>
          <View style={styles.miniToggleKnob} />
        </View>
      );
    case 'driver-wheel':
      return (
        <View style={styles.driverIconWrap}>
          <MaterialCommunityIcons
            name="account"
            size={23}
            color={THEME.forest}
            style={styles.driverHead}
          />
          <View style={styles.steeringBadge}>
            <MaterialCommunityIcons
              name="steering"
              size={15}
              color={THEME.forest}
            />
          </View>
        </View>
      );
    case 'route-pins':
      return (
        <MaterialCommunityIcons
          name="map-marker-path"
          size={26}
          color={THEME.forest}
        />
      );
    case 'wallet':
      return (
        <MaterialCommunityIcons
          name="wallet-outline"
          size={26}
          color={THEME.forest}
        />
      );
    case 'calendar':
      return (
        <MaterialCommunityIcons
          name="calendar-month-outline"
          size={26}
          color={THEME.forest}
        />
      );
    case 'cash-tilt':
      return (
        <MaterialCommunityIcons
          name="cash"
          size={27}
          color={THEME.forest}
          style={{ transform: [{ rotate: '-18deg' }] }}
        />
      );
  }
}

export default function WelcomeScreen() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Cap frame width gracefully on tablets / desktop web while staying edge-to-edge on phones
  const pageWidth = Platform.OS === 'web' ? Math.min(windowWidth, 430) : windowWidth;
  const isCompactHeight = windowHeight < 740;
  const heroHeight = Math.round(
    Math.min(pageWidth * 0.72, windowHeight * (isCompactHeight ? 0.3 : 0.345))
  );
  const headlineSize = pageWidth < 360 || isCompactHeight ? 26 : 29.5;
  const headlineLineHeight = Math.round(headlineSize * 1.19);

  const currentSlide = SLIDES[currentIndex];
  const isLastSlide = currentIndex === SLIDES.length - 1;

  const goToSlide = (index: number) => {
    setCurrentIndex(index);
    scrollRef.current?.scrollTo({ x: index * pageWidth, animated: true });
  };

  const handleNext = () => {
    if (isLastSlide) {
      router.replace('/(auth)/login');
      return;
    }
    goToSlide(currentIndex + 1);
  };

  const handleSkip = () => {
    router.replace('/(auth)/login');
  };

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = e.nativeEvent.contentOffset.x;
    const nextIdx = Math.round(offsetX / pageWidth);
    if (nextIdx >= 0 && nextIdx < SLIDES.length && nextIdx !== currentIndex) {
      setCurrentIndex(nextIdx);
    }
  };

  return (
    <View style={styles.outerShell}>
      <StatusBar style="dark" />

      <View style={[styles.screen, { width: pageWidth }]}>
        {/* Subtle bottom mint wave backdrop matching the reference design */}
        <Image
          source={require('../../assets/bottom_wave.png')}
          style={[
            styles.bottomWave,
            { height: isCompactHeight ? 132 : 164 },
          ]}
          resizeMode="cover"
        />

        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          {/* Header: Brand logo + Partner pill + Skip button */}
          <View style={styles.header}>
            <View style={styles.brandRow}>
              <Image
                source={require('../../assets/partner-drop-mark.png')}
                style={styles.logoMark}
                resizeMode="contain"
              />
              <View style={styles.brandTextBlock}>
                <Text style={styles.brandWordmark}>
                  <Text style={{ color: currentSlide.tankerWordColor }}>
                    Tanker
                  </Text>
                  <Text style={styles.brandSeva}>Seva</Text>
                </Text>
                <View style={styles.partnerPill}>
                  <Text style={styles.partnerPillText}>Partner</Text>
                </View>
              </View>
            </View>

            <TouchableOpacity
              style={styles.skipButton}
              onPress={handleSkip}
              activeOpacity={0.75}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>

          {/* Swipeable Onboarding Slides */}
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            bounces={false}
            decelerationRate="fast"
            onMomentumScrollEnd={handleScrollEnd}
            onScrollEndDrag={(e) => {
              if (Platform.OS === 'web') {
                handleScrollEnd(e);
              }
            }}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {SLIDES.map((slide) => (
              <View
                key={slide.key}
                style={[styles.slidePage, { width: pageWidth }]}
              >
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                  contentContainerStyle={[
                    styles.slideScrollInner,
                    isCompactHeight && styles.slideScrollInnerCompact,
                  ]}
                >
                  {/* Hero Illustration */}
                  <View
                    style={[
                      styles.heroWrap,
                      {
                        height: heroHeight,
                        marginTop: isCompactHeight ? 2 : 8,
                        marginBottom: isCompactHeight ? 8 : 14,
                      },
                    ]}
                  >
                    <Image
                      source={slide.image}
                      style={styles.heroImage}
                      resizeMode="contain"
                    />
                  </View>

                  <View style={styles.copyBlock}>
                    {/* Badge Pill */}
                    <View style={styles.badgePill}>
                      {slide.badgeIcon && (
                        <MaterialCommunityIcons
                          name="trending-up"
                          size={15}
                          color={THEME.forest}
                          style={{ marginRight: 6 }}
                        />
                      )}
                      <Text
                        style={[
                          styles.badgeText,
                          slide.badgeUppercase && styles.badgeTextUppercase,
                        ]}
                      >
                        {slide.badgeText}
                      </Text>
                    </View>

                    {/* Headline */}
                    <Text
                      style={[
                        styles.headline,
                        {
                          fontSize: headlineSize,
                          lineHeight: headlineLineHeight,
                        },
                      ]}
                    >
                      <Text style={styles.headlineGreen}>
                        {slide.titleGreen}
                      </Text>
                      {slide.titleBreakAfterGreen ? '\n' : null}
                      <Text style={styles.headlineDark}>
                        {slide.titleDark}
                      </Text>
                    </Text>

                    {/* Hand-drawn lime-to-green brush stroke underline */}
                    <Image
                      source={require('../../assets/brush_underline.png')}
                      style={styles.brushUnderline}
                      resizeMode="stretch"
                    />

                    {/* Description */}
                    <Text
                      style={[
                        styles.description,
                        isCompactHeight && styles.descriptionCompact,
                      ]}
                    >
                      {slide.description}
                    </Text>

                    {/* Three Feature Highlights */}
                    <View
                      style={[
                        styles.featuresRow,
                        isCompactHeight && styles.featuresRowCompact,
                      ]}
                    >
                      {slide.features.map((feature, idx) => (
                        <React.Fragment key={feature.label}>
                          <View style={styles.featureCol}>
                            <View style={styles.featureIconTile}>
                              <FeatureIcon kind={feature.kind} />
                            </View>
                            <Text style={styles.featureLabel}>
                              {feature.label}
                            </Text>
                          </View>
                          {idx < slide.features.length - 1 && (
                            <View style={styles.featureDivider} />
                          )}
                        </React.Fragment>
                      ))}
                    </View>
                  </View>
                </ScrollView>
              </View>
            ))}
          </ScrollView>

          {/* Footer: Pagination Dots + Full-width Forest Green CTA Button */}
          <View
            style={[
              styles.footer,
              isCompactHeight && styles.footerCompact,
            ]}
          >
            <View style={styles.pagination}>
              {SLIDES.map((slide, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <Pressable
                    key={slide.key}
                    onPress={() => goToSlide(idx)}
                    hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Go to slide ${idx + 1}`}
                    style={[styles.dot, isActive && styles.dotActive]}
                  />
                );
              })}
            </View>

            <TouchableOpacity
              style={[
                styles.ctaButton,
                isCompactHeight && styles.ctaButtonCompact,
              ]}
              onPress={handleNext}
              activeOpacity={0.88}
            >
              <Text style={styles.ctaText}>{currentSlide.ctaLabel}</Text>
              <Ionicons
                name="arrow-forward"
                size={20}
                color={THEME.white}
                style={styles.ctaArrow}
              />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerShell: {
    flex: 1,
    backgroundColor: Platform.OS === 'web' ? COLORS.background : THEME.white,
    alignItems: 'center',
  },
  screen: {
    flex: 1,
    backgroundColor: THEME.white,
    position: 'relative',
    overflow: 'hidden',
  },
  bottomWave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    opacity: 0.96,
  },
  safeArea: {
    flex: 1,
  },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 6,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoMark: {
    width: 40,
    height: 44,
  },
  brandTextBlock: {
    alignItems: 'flex-start',
  },
  brandWordmark: {
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 24,
  },
  brandSeva: {
    color: THEME.brandOrange,
  },
  partnerPill: {
    marginTop: 2,
    backgroundColor: THEME.forest,
    paddingHorizontal: 14,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  partnerPillText: {
    color: THEME.white,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.15,
    lineHeight: 15,
  },
  skipButton: {
    backgroundColor: THEME.pillBg,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  skipText: {
    color: THEME.forestDark,
    fontSize: 14,
    fontWeight: '700',
  },

  /* Carousel */
  carousel: {
    flex: 1,
  },
  carouselContent: {
    flexGrow: 0,
  },
  slidePage: {
    flex: 1,
  },
  slideScrollInner: {
    paddingBottom: 10,
  },
  slideScrollInnerCompact: {
    paddingBottom: 4,
  },
  heroWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.white,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },

  /* Text Content */
  copyBlock: {
    paddingHorizontal: 22,
  },
  badgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.pillBg,
    borderColor: THEME.pillBorder,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 12,
  },
  badgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: THEME.badgeInk,
    letterSpacing: 0.1,
  },
  badgeTextUppercase: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.85,
  },
  headline: {
    fontWeight: '800',
    letterSpacing: -0.7,
    color: THEME.ink,
  },
  headlineGreen: {
    color: THEME.forest,
  },
  headlineDark: {
    color: THEME.ink,
  },
  brushUnderline: {
    width: 170,
    height: 14,
    marginTop: 4,
    marginBottom: 12,
    marginLeft: -2,
  },
  description: {
    fontSize: 14.5,
    lineHeight: 22,
    color: THEME.body,
    fontWeight: '500',
    marginBottom: 22,
  },
  descriptionCompact: {
    fontSize: 13.5,
    lineHeight: 20,
    marginBottom: 14,
  },

  /* Feature Row */
  featuresRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingTop: 2,
    paddingBottom: 6,
  },
  featuresRowCompact: {
    paddingTop: 0,
    paddingBottom: 2,
  },
  featureCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  featureIconTile: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: THEME.iconBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
  },
  featureLabel: {
    fontSize: 12.5,
    lineHeight: 16.5,
    fontWeight: '600',
    color: THEME.ink,
    textAlign: 'center',
  },
  featureDivider: {
    width: 1,
    height: 54,
    backgroundColor: THEME.divider,
    marginTop: 10,
  },

  /* Custom Slide 2 mini icons matching reference */
  miniToggleTrack: {
    width: 30,
    height: 16,
    borderRadius: 999,
    borderWidth: 1.9,
    borderColor: THEME.forest,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 2,
  },
  miniToggleKnob: {
    width: 9,
    height: 9,
    borderRadius: 999,
    borderWidth: 1.7,
    borderColor: THEME.forest,
    backgroundColor: THEME.iconBg,
  },
  driverIconWrap: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  driverHead: {
    marginTop: -1,
  },
  steeringBadge: {
    position: 'absolute',
    bottom: -1,
    backgroundColor: THEME.iconBg,
    borderRadius: 999,
    padding: 1,
  },

  /* Footer */
  footer: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 16,
  },
  footerCompact: {
    paddingTop: 4,
    paddingBottom: 10,
  },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: THEME.dotInactive,
  },
  dotActive: {
    width: 24,
    backgroundColor: THEME.forest,
  },
  ctaButton: {
    height: 54,
    backgroundColor: THEME.forest,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    shadowColor: THEME.forestDark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  ctaButtonCompact: {
    height: 49,
  },
  ctaText: {
    color: THEME.white,
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  ctaArrow: {
    marginLeft: 10,
  },
});
