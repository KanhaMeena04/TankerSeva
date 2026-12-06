import { Redirect } from 'expo-router';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { useSupplierAuthStore } from '../src/store/authStore';
import { COLORS } from '../src/theme/colors';

export default function SupplierIndexScreen() {
  const { user, isLoading } = useSupplierAuthStore();

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <Image source={require('../assets/logo.png')} style={styles.logoImg} resizeMode="contain" />
        <Text style={styles.brand}>TankerSeva Partner</Text>
        <Text style={styles.tagline}>Supplier Operations &amp; Driver Delivery Mode</Text>
        <ActivityIndicator size="large" color={COLORS.secondary} style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  if (user.role === USER_ROLES.DRIVER) {
    return <Redirect href="/driver-mode" />;
  }

  return <Redirect href="/(tabs)/dashboard" />;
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
  brand: { fontSize: 30, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.5 },
  tagline: { fontSize: 14, color: COLORS.sand, marginTop: 6, textAlign: 'center' },
});
