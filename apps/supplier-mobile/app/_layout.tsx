import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { configureSupplierNotifications } from '../src/services/offerNotifications';
import { useSupplierAuthStore } from '../src/store/authStore';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 20_000 } },
});

export default function SupplierRootLayout() {
  const initialize = useSupplierAuthStore((s) => s.initialize);

  useEffect(() => {
    void initialize().catch(() => undefined);
    void Promise.resolve(configureSupplierNotifications()).catch(() => undefined);
  }, [initialize]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <Stack screenOptions={{ headerShown: false }} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
