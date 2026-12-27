import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiClientError } from '@tankerseva/api-client';
import { customerApi, markOnboardingSeen } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const HERO_FADE_BANDS = Array.from({ length: 32 }, (_, i) => {
  const t = i / 31;
  // Smoothly ramp from transparent (0) to pure white (1) by 72% of the fade height
  // so the centered logo blends seamlessly with zero visible box edge.
  const eased = Math.min(1, Math.pow(t / 0.72, 1.5));
  return Number(eased.toFixed(3));
});

interface OnboardingSlide {
  id: number;
  layout: 'TEXT_TOP' | 'IMAGE_TOP';
  titleLine1: string;
  titleLead: string;
  titleHighlight: string;
  desc: string;
  image: ReturnType<typeof require>;
}

const SLIDES: OnboardingSlide[] = [
  {
    id: 0,
    layout: 'TEXT_TOP',
    titleLine1: 'Water Supply,',
    titleLead: 'Anytime, ',
    titleHighlight: 'Anywhere',
    desc: 'Book a water tanker in just a few taps at your home, business, or construction site.',
    image: require('../../assets/spl1.png'),
  },
  {
    id: 1,
    layout: 'IMAGE_TOP',
    titleLine1: 'Reliable &',
    titleLead: 'Verified ',
    titleHighlight: 'Suppliers',
    desc: 'Get water from trusted and quality-checked tanker partners in your area.',
    image: require('../../assets/spl2.png'),
  },
  {
    id: 2,
    layout: 'IMAGE_TOP',
    titleLine1: 'Schedule, Track',
    titleLead: '& Stay ',
    titleHighlight: 'In Control',
    desc: 'Book instantly, choose your time, track your delivery and get real-time updates.',
    image: require('../../assets/spl4.png'),
  },
];

export default function CustomerWelcomeScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ step?: string; openAuth?: string }>();
  const setSession = useCustomerAuthStore((s) => s.setSession);

  const parsedStep = Number(params.step);
  const initialStep =
    Number.isFinite(parsedStep) && parsedStep >= 0 && parsedStep < SLIDES.length ? parsedStep : 0;

  const [step, setStep] = useState<number>(initialStep);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(params.openAuth === '1');

  // Auth Popup State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loadingOtp, setLoadingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);

  const autoVerifyTriggeredRef = useRef(false);

  // Animations
  const slideFadeAnim = useRef(new Animated.Value(1)).current;
  const slideOffsetAnim = useRef(new Animated.Value(0)).current;
  const modalScaleAnim = useRef(new Animated.Value(0.92)).current;
  const otpRevealAnim = useRef(new Animated.Value(0)).current;
  const flipAnim = useRef(new Animated.Value(0)).current;
  const screenSwitchOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (Number.isFinite(parsedStep) && parsedStep >= 0 && parsedStep < SLIDES.length) {
      setStep(parsedStep);
    }
  }, [parsedStep]);

  useEffect(() => {
    if (params.openAuth === '1') {
      setAuthModalOpen(true);
    }
  }, [params.openAuth]);

  // Animate slide transition when step changes
  const goToStep = (nextStep: number) => {
    const dir = nextStep > step ? 1 : -1;
    slideFadeAnim.setValue(0.35);
    slideOffsetAnim.setValue(dir * 28);
    setStep(nextStep);
    Animated.parallel([
      Animated.timing(slideFadeAnim, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideOffsetAnim, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Animate Center Auth Modal open
  useEffect(() => {
    if (authModalOpen) {
      modalScaleAnim.setValue(0.88);
      flipAnim.setValue(0);
      setVerifiedSuccess(false);
      Animated.spring(modalScaleAnim, {
        toValue: 1,
        friction: 7,
        tension: 65,
        useNativeDriver: true,
      }).start();
    }
  }, [authModalOpen, modalScaleAnim, flipAnim]);

  // Smooth reveal animation for the OTP section below the form inside the popup
  useEffect(() => {
    Animated.timing(otpRevealAnim, {
      toValue: otpSent ? 1 : 0,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [otpSent, otpRevealAnim]);

  const formatMobile = (raw: string) => {
    const cleaned = raw.replace(/[\s-]/g, '');
    if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
    return cleaned;
  };

  const handleGetStarted = () => {
    void markOnboardingSeen().catch(() => {});
    Animated.timing(screenSwitchOpacity, {
      toValue: 0,
      duration: 240,
      useNativeDriver: true,
    }).start(() => router.replace('/(tabs)/home'));
  };

  const handleSendOtp = async () => {
    const digits = mobile.replace(/\D/g, '');
    if (!firstName.trim()) {
      Alert.alert('First Name Required', 'Please enter your first name.');
      return;
    }
    if (digits.length < 10) {
      Alert.alert('Mobile Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setLoadingOtp(true);
    autoVerifyTriggeredRef.current = false;
    try {
      const normalized = formatMobile(mobile);
      const res = await customerApi.auth.requestOtp({
        mobile: normalized,
        role: 'CUSTOMER',
        purpose: 'LOGIN',
      });
      setDevHint(res.data.devOtp ?? null);
      setOtp('');
      setOtpSent(true);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : (err as Error)?.message || 'Failed to send OTP';
      Alert.alert('OTP Error', msg);
    } finally {
      setLoadingOtp(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otp).trim();
    if (code.length < 4 || verifying || verifiedSuccess) return;
    setVerifying(true);
    try {
      const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
      const res = await customerApi.auth.verifyOtp({
        mobile: formatMobile(mobile),
        otp: code,
        role: 'CUSTOMER',
        name: fullName || undefined,
      });

      await setSession(res.data.user, res.data.tokens.accessToken, res.data.tokens.refreshToken);

      // Flip animation on verification -> smooth transition to Home screen
      setVerifiedSuccess(true);
      Animated.sequence([
        Animated.timing(flipAnim, {
          toValue: 1,
          duration: 520,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.delay(380),
        Animated.timing(screenSwitchOpacity, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setAuthModalOpen(false);
        router.replace('/(tabs)/home');
      });
    } catch (err) {
      autoVerifyTriggeredRef.current = false;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : (err as Error)?.message || 'Invalid OTP';
      Alert.alert('Verification Failed', msg);
    } finally {
      setVerifying(false);
    }
  };

  // Auto-verify when 6 digits are entered
  useEffect(() => {
    const cleanOtp = otp.replace(/\D/g, '');
    if (otpSent && cleanOtp.length === 6 && !autoVerifyTriggeredRef.current && !verifying) {
      autoVerifyTriggeredRef.current = true;
      void handleVerifyOtp(cleanOtp);
    }
  }, [otp, otpSent, verifying]);

  const current = SLIDES[step];
  const isLastSlide = step === SLIDES.length - 1;

  const frontRotateY = flipAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '90deg', '180deg'],
  });
  const backRotateY = flipAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['180deg', '90deg', '0deg'],
  });
  const frontOpacity = flipAnim.interpolate({
    inputRange: [0, 0.49, 0.5, 1],
    outputRange: [1, 1, 0, 0],
  });
  const backOpacity = flipAnim.interpolate({
    inputRange: [0, 0.49, 0.5, 1],
    outputRange: [0, 0, 1, 1],
  });

  const otpSectionMaxHeight = otpRevealAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 290],
  });
  const otpSectionTranslateY = otpRevealAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [16, 0],
  });

  return (
    <SafeAreaView
      style={styles.root}
      edges={isLastSlide ? ['bottom', 'left', 'right'] : ['top', 'bottom', 'left', 'right']}
    >
      <Animated.View style={[styles.container, { opacity: screenSwitchOpacity }]}>
        {/* Large Centered Logo at Top (slides 0-1 only; last slide embeds logo in top curved hero) */}
        {!isLastSlide && (
          <View style={styles.logoHeader}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.topLogo}
              resizeMode="contain"
            />
          </View>
        )}

        {/* Animated Slide Body */}
        <Animated.View
          style={[
            styles.slideBody,
            {
              opacity: slideFadeAnim,
              transform: [{ translateX: slideOffsetAnim }],
            },
          ]}
        >
          {isLastSlide ? (
            <ScrollView
              contentContainerStyle={styles.doorstepScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Top Curved Hero Image with Bottom Fade & Embedded Logo (Waseeny-style) */}
              <View style={styles.rjwdaHeroOuter}>
                <View style={styles.rjwdaHeroWrap}>
                  <Image
                    source={require('../../assets/rjwda.jpg')}
                    style={styles.rjwdaImg}
                    resizeMode="cover"
                  />
                  <View style={styles.rjwdaBottomFade} pointerEvents="none">
                    {Platform.OS === 'web' ? (
                      <View
                        style={
                          {
                            flex: 1,
                            width: '100%',
                            backgroundImage:
                              'linear-gradient(to bottom, rgba(255,255,255,0) 0%, rgba(255,255,255,0.55) 42%, rgba(255,255,255,0.92) 72%, rgba(255,255,255,1) 100%)',
                          } as any
                        }
                      />
                    ) : (
                      HERO_FADE_BANDS.map((alpha, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.rjwdaTopFadeBand,
                            { backgroundColor: `rgba(255, 255, 255, ${alpha})` },
                          ]}
                        />
                      ))
                    )}
                  </View>
                  <View style={styles.heroLogoWrap}>
                    <Image
                      source={require('../../assets/logo.png')}
                      style={styles.heroLogoImg}
                      resizeMode="contain"
                    />
                  </View>
                </View>
              </View>

              <View style={styles.doorstepHead}>
                <Text style={styles.doorstepTitle}>
                  Reliable Water Supply{'\n'}at Your{' '}
                  <Text style={styles.doorstepTitleAccent}>Doorstep</Text>
                </Text>
                <View style={styles.doorstepUnderline} />
                <Text style={styles.doorstepSub}>
                  Book a water tanker, track in real-time, and enjoy timely &amp; hassle-free water
                  delivery for your home, society or business.
                </Text>
              </View>

              <View style={styles.featuresStrip}>
                <View style={styles.featureCol}>
                  <View style={styles.featureIconBox}>
                    <Ionicons name="calendar-outline" size={20} color="#123456" />
                  </View>
                  <Text style={styles.featureLabel}>Easy{'\n'}Booking</Text>
                </View>
                <View style={styles.featureDivider} />
                <View style={styles.featureCol}>
                  <View style={styles.featureIconBox}>
                    <Ionicons name="location-outline" size={20} color="#123456" />
                  </View>
                  <Text style={styles.featureLabel}>Live{'\n'}Tracking</Text>
                </View>
                <View style={styles.featureDivider} />
                <View style={styles.featureCol}>
                  <View style={styles.featureIconBox}>
                    <Ionicons name="flash-outline" size={20} color="#123456" />
                  </View>
                  <Text style={styles.featureLabel}>Fast &amp;{'\n'}On-time Delivery</Text>
                </View>
              </View>
            </ScrollView>
          ) : current.layout === 'TEXT_TOP' ? (
            <>
              <View style={styles.textBlockTop}>
                <Text style={styles.heading}>
                  {current.titleLine1}
                  {'\n'}
                  {current.titleLead}
                  <Text style={styles.headingHighlight}>{current.titleHighlight}</Text>
                </Text>
                <Text style={styles.subtitle}>{current.desc}</Text>
              </View>

              <View style={styles.heroWrapBottom}>
                <Image source={current.image} style={styles.spl1Img} resizeMode="cover" />
              </View>
            </>
          ) : (
            <>
              <View style={styles.heroWrapTop}>
                <Image source={current.image} style={styles.splTopImg} resizeMode="contain" />
              </View>

              <View style={styles.textBlockBottom}>
                <Text style={styles.heading}>
                  {current.titleLine1}
                  {'\n'}
                  {current.titleLead}
                  <Text style={styles.headingHighlight}>{current.titleHighlight}</Text>
                </Text>
                <Text style={styles.subtitle}>{current.desc}</Text>
              </View>
            </>
          )}
        </Animated.View>

        {/* Bottom Aqua Wave Accent + Dots (slides 0-1 only) + Controls */}
        <View style={styles.bottomSection}>
          {!isLastSlide && (
            <>
              <View style={styles.waveBandWrap} pointerEvents="none">
                <View style={styles.waveGlowLeft} />
                <View style={styles.waveGlowRight} />
              </View>

              <View style={styles.dotsRow}>
                {SLIDES.map((s, idx) => (
                  <Pressable key={s.id} onPress={() => goToStep(idx)} hitSlop={8}>
                    <View style={[styles.dot, idx === step && styles.dotActive]} />
                  </Pressable>
                ))}
              </View>
            </>
          )}

          {isLastSlide ? (
            <Pressable style={styles.doorstepStartBtn} onPress={handleGetStarted}>
              <Text style={styles.primaryBtnText}>Get Started →</Text>
            </Pressable>
          ) : (
            <View style={styles.footerNavRow}>
              <Pressable onPress={() => goToStep(SLIDES.length - 1)} hitSlop={12}>
                <Text style={styles.skipText}>Skip</Text>
              </Pressable>

              <Pressable style={styles.nextPillBtn} onPress={() => goToStep(step + 1)}>
                <Text style={styles.primaryBtnText}>Next →</Text>
              </Pressable>
            </View>
          )}
        </View>
      </Animated.View>

      {/* ==================== CENTER POPUP WITH OCEAN BLUE BACKDROP ==================== */}
      <Modal
        visible={authModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !verifiedSuccess && setAuthModalOpen(false)}
      >
        <View style={styles.blueModalBackdrop}>
          <KeyboardAvoidingView
            style={styles.modalKeyboardWrap}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.modalScrollCenter}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Animated.View
                style={[
                  styles.flipCardContainer,
                  { transform: [{ scale: modalScaleAnim }] },
                ]}
              >
                {/* FRONT FACE: Name + Mobile + Animated OTP */}
                <Animated.View
                  pointerEvents={verifiedSuccess ? 'none' : 'auto'}
                  style={[
                    styles.popupCard,
                    {
                      opacity: frontOpacity,
                      transform: [{ perspective: 1100 }, { rotateY: frontRotateY }],
                    },
                  ]}
                >
                  <Pressable
                    style={styles.popupCloseBtn}
                    onPress={() => setAuthModalOpen(false)}
                    hitSlop={10}
                  >
                    <Ionicons name="close" size={20} color="#123456" />
                  </Pressable>

                  <View style={styles.popupLogoWrap}>
                    <Image
                      source={require('../../assets/logo.png')}
                      style={styles.popupLogo}
                      resizeMode="contain"
                    />
                  </View>

                  <Text style={styles.popupTitle}>Get Started with TankerSeva</Text>
                  <Text style={styles.popupSub}>
                    Enter your details and verify via mobile OTP
                  </Text>

                  <View style={styles.nameRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>
                        First Name <Text style={{ color: '#123456' }}>*</Text>
                      </Text>
                      <TextInput
                        value={firstName}
                        onChangeText={setFirstName}
                        editable={!otpSent}
                        placeholder="First Name"
                        placeholderTextColor="#94A3B8"
                        style={[styles.input, otpSent && styles.inputLocked]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Last Name</Text>
                      <TextInput
                        value={lastName}
                        onChangeText={setLastName}
                        editable={!otpSent}
                        placeholder="Last Name"
                        placeholderTextColor="#94A3B8"
                        style={[styles.input, otpSent && styles.inputLocked]}
                      />
                    </View>
                  </View>

                  <Text style={styles.fieldLabel}>
                    Mobile Number <Text style={{ color: '#123456' }}>*</Text>
                  </Text>
                  <View style={[styles.mobileWrap, otpSent && styles.inputLocked]}>
                    <Text style={styles.countryPrefix}>+91</Text>
                    <TextInput
                      value={mobile}
                      onChangeText={setMobile}
                      editable={!otpSent}
                      keyboardType="phone-pad"
                      maxLength={14}
                      placeholder="10-digit mobile number"
                      placeholderTextColor="#94A3B8"
                      style={styles.mobileInput}
                    />
                    {otpSent && (
                      <Pressable
                        onPress={() => {
                          setOtpSent(false);
                          setOtp('');
                          setDevHint(null);
                        }}
                      >
                        <Text style={styles.changeMobLink}>Edit</Text>
                      </Pressable>
                    )}
                  </View>

                  {!otpSent && (
                    <Pressable
                      style={[styles.popupPrimaryBtn, loadingOtp && { opacity: 0.65 }]}
                      disabled={loadingOtp}
                      onPress={handleSendOtp}
                    >
                      {loadingOtp ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.popupPrimaryTxt}>Send OTP →</Text>
                      )}
                    </Pressable>
                  )}

                  {/* Animated OTP Reveal Below Inside Same Popup */}
                  <Animated.View
                    style={[
                      styles.otpRevealWrap,
                      {
                        maxHeight: otpSectionMaxHeight,
                        opacity: otpRevealAnim,
                        transform: [{ translateY: otpSectionTranslateY }],
                      },
                    ]}
                  >
                    <View style={styles.otpDivider} />

                    {devHint && (
                      <Pressable style={styles.devBanner} onPress={() => setOtp(devHint)}>
                        <Ionicons name="key-outline" size={15} color="#123456" />
                        <Text style={styles.devText}>
                          Test OTP: {devHint} (Tap to auto-fill)
                        </Text>
                      </Pressable>
                    )}

                    <Text style={styles.fieldLabel}>Enter 6-Digit OTP *</Text>
                    <TextInput
                      value={otp}
                      onChangeText={setOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                      placeholder="• • • • • •"
                      placeholderTextColor="#94A3B8"
                      style={styles.otpInput}
                    />
                    <Text style={styles.autoHint}>
                      Auto-verifies once all 6 digits are entered
                    </Text>

                    <Pressable
                      style={[styles.popupPrimaryBtn, verifying && { opacity: 0.65 }]}
                      disabled={verifying}
                      onPress={() => void handleVerifyOtp()}
                    >
                      {verifying ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.popupPrimaryTxt}>Verify &amp; Enter Home →</Text>
                      )}
                    </Pressable>

                    <View style={styles.resendRow}>
                      <Pressable onPress={handleSendOtp} disabled={loadingOtp}>
                        <Text style={styles.resendTxt}>
                          {loadingOtp ? 'Sending...' : 'Resend OTP'}
                        </Text>
                      </Pressable>
                    </View>
                  </Animated.View>
                </Animated.View>

                {/* BACK FACE: Smooth 3D Flip Verification Success Card */}
                {verifiedSuccess && (
                  <Animated.View
                    style={[
                      styles.popupCard,
                      styles.flipBackCard,
                      {
                        opacity: backOpacity,
                        transform: [{ perspective: 1100 }, { rotateY: backRotateY }],
                      },
                    ]}
                  >
                    <Image
                      source={require('../../assets/logo.png')}
                      style={styles.popupLogo}
                      resizeMode="contain"
                    />
                    <View style={styles.successCircle}>
                      <Ionicons name="checkmark" size={38} color="#FFFFFF" />
                    </View>
                    <Text style={styles.successTitle}>Connected &amp; Verified!</Text>
                    <Text style={styles.successSub}>
                      Welcome to TankerSeva{firstName ? `, ${firstName.trim()}` : ''}. Taking you to Home...
                    </Text>
                  </Animated.View>
                )}
              </Animated.View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
  },
  doorstepScroll: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  rjwdaHeroOuter: {
    width: '100%',
    alignItems: 'center',
    overflow: 'hidden',
  },
  rjwdaHeroWrap: {
    width: SCREEN_WIDTH + 60,
    height: Math.max(360, Math.round(SCREEN_HEIGHT * 0.48)),
    borderBottomLeftRadius: Math.round((SCREEN_WIDTH + 60) * 0.5),
    borderBottomRightRadius: Math.round((SCREEN_WIDTH + 60) * 0.5),
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  rjwdaImg: {
    width: '100%',
    height: '100%',
  },
  rjwdaBottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '58%',
    flexDirection: 'column',
  },
  rjwdaTopFadeBand: {
    flex: 1,
    width: '100%',
    marginTop: -1,
  },
  heroLogoWrap: {
    position: 'absolute',
    bottom: 14,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLogoImg: {
    width: 245,
    height: 105,
  },
  doorstepHead: {
    paddingHorizontal: 22,
    paddingTop: 8,
    alignItems: 'center',
  },
  doorstepTitle: {
    fontSize: 26,
    lineHeight: 33,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    letterSpacing: -0.4,
  },
  doorstepTitleAccent: {
    color: '#123456',
  },
  doorstepUnderline: {
    width: 112,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#123456',
    marginTop: 4,
    marginBottom: 10,
    transform: [{ rotate: '-1deg' }],
  },
  doorstepSub: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
    color: '#334155',
    textAlign: 'center',
    maxWidth: 320,
  },
  featuresStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 4,
  },
  featureCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  featureIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#EAF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  featureDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#E2E8F0',
  },
  doorstepStartBtn: {
    width: '100%',
    height: 54,
    borderRadius: 999,
    backgroundColor: '#123456',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#123456',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  logoHeader: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: Platform.OS === 'android' ? 28 : 14,
    paddingBottom: 6,
  },
  topLogo: {
    width: Math.min(SCREEN_WIDTH * 0.68, 250),
    height: 76,
  },
  slideBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 12,
  },
  textBlockTop: {
    paddingHorizontal: 26,
    paddingTop: 6,
  },
  textBlockBottom: {
    paddingHorizontal: 26,
    paddingBottom: 8,
  },
  heading: {
    fontSize: 30,
    fontWeight: '800',
    color: '#123456',
    lineHeight: 37,
    letterSpacing: -0.4,
  },
  headingHighlight: {
    color: '#123456',
  },
  subtitle: {
    marginTop: 10,
    fontSize: 14.5,
    color: '#475569',
    lineHeight: 21,
  },
  heroWrapBottom: {
    flex: 1,
    marginTop: 14,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  spl1Img: {
    width: '100%',
    height: '100%',
    maxHeight: 310,
  },
  heroWrapTop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  splTopImg: {
    width: '100%',
    height: '100%',
    maxHeight: 280,
  },

  bottomSection: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 26,
    paddingBottom: 22,
    paddingTop: 10,
    position: 'relative',
  },
  waveBandWrap: {
    position: 'absolute',
    top: -18,
    left: 0,
    right: 0,
    height: 28,
    overflow: 'hidden',
  },
  waveGlowLeft: {
    position: 'absolute',
    left: -30,
    top: 4,
    width: SCREEN_WIDTH * 0.75,
    height: 44,
    borderTopLeftRadius: 180,
    borderTopRightRadius: 180,
    backgroundColor: '#E0F4FD',
    opacity: 0.9,
  },
  waveGlowRight: {
    position: 'absolute',
    right: -30,
    top: 8,
    width: SCREEN_WIDTH * 0.68,
    height: 40,
    borderTopLeftRadius: 160,
    borderTopRightRadius: 160,
    backgroundColor: '#BAE6FD',
    opacity: 0.6,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
    marginTop: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#CBD5E1',
  },
  dotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#123456',
  },
  footerNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  skipText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#475569',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  nextPillBtn: {
    backgroundColor: '#123456',
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: 32,
    shadowColor: '#123456',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fullGetStartedBtn: {
    width: '100%',
    backgroundColor: '#123456',
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    shadowColor: '#123456',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Center Ocean-Blue Backdrop Popup */
  blueModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 120, 201, 0.78)',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  modalKeyboardWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  modalScrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 20,
  },
  flipCardContainer: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    position: 'relative',
  },
  popupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 22,
    shadowColor: '#123456',
    shadowOpacity: 0.25,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
    backfaceVisibility: 'hidden',
  },
  flipBackCard: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  popupCloseBtn: {
    position: 'absolute',
    right: 16,
    top: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F2FAFD',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  popupLogoWrap: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  popupLogo: {
    width: 195,
    height: 58,
  },
  popupTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#123456',
    textAlign: 'center',
  },
  popupSub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#123456',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1.5,
    borderColor: '#D9E8EF',
    backgroundColor: '#F2FAFD',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: '#123456',
    marginBottom: 12,
  },
  inputLocked: {
    opacity: 0.72,
    backgroundColor: '#F8FAFC',
  },
  mobileWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#D9E8EF',
    backgroundColor: '#F2FAFD',
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  countryPrefix: {
    fontSize: 14,
    fontWeight: '800',
    color: '#123456',
    marginRight: 8,
    paddingRight: 8,
    borderRightWidth: 1,
    borderRightColor: '#D9E8EF',
  },
  mobileInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
    fontWeight: '700',
    color: '#123456',
  },
  changeMobLink: {
    fontSize: 12,
    fontWeight: '800',
    color: '#123456',
    paddingLeft: 8,
  },
  popupPrimaryBtn: {
    backgroundColor: '#123456',
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#123456',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  popupPrimaryTxt: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  otpRevealWrap: {
    overflow: 'hidden',
  },
  otpDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 12,
  },
  devBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: '#7DD3FC',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  devText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#123456',
  },
  otpInput: {
    borderWidth: 1.5,
    borderColor: '#123456',
    backgroundColor: '#F2FAFD',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 6,
    textAlign: 'center',
    color: '#123456',
  },
  autoHint: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 12,
  },
  resendRow: {
    alignItems: 'center',
    marginTop: 10,
  },
  resendTxt: {
    fontSize: 13,
    fontWeight: '800',
    color: '#123456',
  },
  successCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#009F9A',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
    marginBottom: 14,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#123456',
    textAlign: 'center',
  },
  successSub: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
