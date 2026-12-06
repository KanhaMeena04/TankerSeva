import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { USER_ROLES } from '@tankerseva/shared-constants';
import { useSupplierAuthStore } from '../src/store/authStore';
import { COLORS } from '../src/theme/colors';

export default function SupplierIndexScreen() {
  const { user, isLoading } = useSupplierAuthStore();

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

  if (user.role === USER_ROLES.DRIVER) {
    return <Redirect href="/driver-mode" />;
  }

  return <Redirect href="/(tabs)/dashboard" />;
}
