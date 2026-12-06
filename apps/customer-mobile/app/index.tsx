import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useCustomerAuthStore } from '../src/store/authStore';
import { COLORS } from '../src/theme/colors';

export default function IndexScreen() {
  const { user, isLoading } = useCustomerAuthStore();

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.primary }}>
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  return <Redirect href="/(tabs)/home" />;
}
