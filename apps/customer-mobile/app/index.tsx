import { useEffect, useRef, useState } from 'react';
import { Redirect } from 'expo-router';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { hasSeenOnboarding } from '../src/services/api';
import { useCustomerAuthStore } from '../src/store/authStore';

export default function IndexScreen() {
  const { user, isLoading } = useCustomerAuthStore();
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [onboardingSeen, setOnboardingSeen] = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    hasSeenOnboarding()
      .then((seen) => setOnboardingSeen(seen))
      .catch(() => {})
      .finally(() => setOnboardingChecked(true));

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 7,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => setMinDelayDone(true), 2000);
    return () => clearTimeout(timer);
  }, [fadeAnim, scaleAnim]);

  if (isLoading || !minDelayDone || !onboardingChecked) {
    return (
      <View style={styles.splash}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}>
          <Image
            source={require('../assets/logo.png')}
            style={styles.logoImg}
            resizeMode="contain"
          />
        </Animated.View>
      </View>
    );
  }

  if (!user && !onboardingSeen) {
    return <Redirect href="/(auth)/welcome?step=2" />;
  }

  return <Redirect href="/(tabs)/home" />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 32,
  },
  logoImg: {
    width: 280,
    height: 140,
  },
});
