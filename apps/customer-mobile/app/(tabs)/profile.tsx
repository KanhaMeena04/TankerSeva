import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, ScreenCard } from '../../src/components/Ui';
import { customerApi } from '../../src/services/api';
import { useCustomerAuthStore } from '../../src/store/authStore';
import { COLORS } from '../../src/theme/colors';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const { user, logout } = useCustomerAuthStore();

  const handleDeleteRequest = async () => {
    await customerApi.customers.requestDeletion('User requested via mobile app');
    Alert.alert('Submitted', 'Your account deletion request has been logged.');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <ScreenCard>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.meta}>{user?.mobile} · Language: {user?.language?.toUpperCase()}</Text>
      </ScreenCard>

      <View style={{ gap: 10 }}>
        <PrimaryButton label="Saved Addresses" variant="outline" onPress={() => router.push('/profile/addresses')} />
        <PrimaryButton label="Payment Receipts" variant="outline" onPress={() => router.push('/payments')} />
        <PrimaryButton label="Support Tickets" variant="outline" onPress={() => router.push('/profile/support')} />
        <PrimaryButton
          label="Logout"
          onPress={async () => {
            await logout();
            router.replace('/(auth)/login');
          }}
        />
        <PrimaryButton label="Request Account Deletion" variant="danger" onPress={handleDeleteRequest} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
});
