import { useEffect } from 'react';
import { Platform } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { configureSupplierNotifications } from '../src/services/offerNotifications';
import { useSupplierAuthStore } from '../src/store/authStore';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 20_000 } },
});

function loadWebTypography() {
  if (Platform.OS !== 'web') return;
  const doc = (
    globalThis as {
      document?: {
        getElementById: (id: string) => unknown;
        createElement: (tag: string) => {
          id?: string;
          rel?: string;
          href?: string;
          textContent?: string;
        };
        head?: { appendChild: (el: unknown) => void };
      };
    }
  ).document;
  if (!doc?.head) return;

  if (!doc.getElementById('ts-plus-jakarta-font')) {
    const link = doc.createElement('link');
    link.id = 'ts-plus-jakarta-font';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';
    doc.head.appendChild(link);
  }

  if (!doc.getElementById('ts-global-font-style')) {
    const style = doc.createElement('style');
    style.id = 'ts-global-font-style';
    style.textContent = `
      html, body, #root, input, button, textarea, select {
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
      }
    `;
    doc.head.appendChild(style);
  }
}

export default function SupplierRootLayout() {
  const initialize = useSupplierAuthStore((s) => s.initialize);

  useEffect(() => {
    loadWebTypography();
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
