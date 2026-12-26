import { useEffect, useRef } from 'react';
import { useRootNavigationState, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, View } from 'react-native';
import { USER_ROLES, SUPPLIER_VERIFICATION_STATUSES } from '@tankerseva/shared-constants';
import { supplierApi } from '../src/services/api';
import { useSupplierAuthStore } from '../src/store/authStore';
import { COLORS } from '../src/theme/colors';

export default function SupplierIndexScreen() {
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  const { user, isLoading } = useSupplierAuthStore();
  const navigatedRef = useRef(false);

  useEffect(() => {
    if (isLoading || !rootNavigationState?.key || navigatedRef.current) return;
    navigatedRef.current = true;

    if (!user) {
      void (async () => {
        try {
          const key = 'ts_supplier_seen_onboarding';
          const webStorage = (globalThis as any)?.localStorage;
          const seen =
            Platform.OS === 'web'
              ? Boolean(webStorage && webStorage.getItem(key) === '1')
              : (await SecureStore.getItemAsync(key)) === '1';

          if (!seen) {
            if (Platform.OS === 'web') {
              try {
                webStorage?.setItem(key, '1');
              } catch {
                // ignore
              }
            } else {
              await SecureStore.setItemAsync(key, '1');
            }
            router.replace('/(auth)/onboarding');
            return;
          }
        } catch {
          // ignore storage errors
        }
        router.replace('/(auth)/login');
      })();
      return;
    }

    if (user.role === USER_ROLES.DRIVER) {
      router.replace('/driver-mode');
      return;
    }

    void (async () => {
      try {
        const dash = await supplierApi.suppliers.getDashboard();
        if (dash.data.profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
          router.replace('/(tabs)/dashboard');
        } else {
          router.replace('/(auth)/onboarding');
        }
      } catch {
        router.replace('/(auth)/onboarding');
      }
    })();
  }, [isLoading, rootNavigationState?.key, user, router]);

  return (
    <View style={styles.splash}>
      <Image source={require('../assets/logo.png')} style={styles.logoImg} resizeMode="contain" />
      <Text style={styles.brand}>TankerSeva Partner</Text>
      <Text style={styles.tagline}>Supplier Operations &amp; Driver Delivery Mode</Text>
      <ActivityIndicator size="large" color={COLORS.secondary} style={{ marginTop: 24 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    padding: 24,
  },
  logoImg: {
    width: 112,
    height: 112,
    borderRadius: 24,
    marginBottom: 16,
  },
  brand: { fontSize: 30, fontWeight: '900', color: COLORS.surface, letterSpacing: -0.5 },
  tagline: { fontSize: 14, color: COLORS.sand, marginTop: 6, textAlign: 'center' },
});
