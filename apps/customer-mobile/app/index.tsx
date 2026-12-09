import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';
import { useCustomerAuthStore } from '../src/store/authStore';

export default function IndexScreen() {
  const { user, isLoading } = useCustomerAuthStore();
  const [minDelayDone, setMinDelayDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinDelayDone(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading || !minDelayDone) {
    return (
      <View style={styles.splash}>
        <Image
          source={require('../assets/logo.png')}
          style={styles.logoImg}
          resizeMode="contain"
        />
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
    backgroundColor: '#FFFFFF',
    padding: 32,
  },
  logoImg: {
    width: 240,
    height: 120,
  },
});
