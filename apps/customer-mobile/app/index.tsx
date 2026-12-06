import { Redirect } from 'expo-router';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useCustomerAuthStore } from '../src/store/authStore';
import { COLORS } from '../src/theme/colors';

export default function IndexScreen() {
  const { user, isLoading } = useCustomerAuthStore();

  if (isLoading) {
    return (
      <View style={styles.splash}>
        <Image source={require('../assets/logo.png')} style={styles.logoImg} resizeMode="contain" />
        <Text style={styles.brand}>TankerSeva</Text>
        <Text style={styles.tagline}>Pure Water Tankers, Delivered On Time</Text>
        <ActivityIndicator size="large" color={COLORS.secondary} style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return <Redirect href="/(tabs)/home" />;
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
  brand: { fontSize: 32, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.5 },
  tagline: { fontSize: 14, color: COLORS.sand, marginTop: 6, textAlign: 'center' },
});
