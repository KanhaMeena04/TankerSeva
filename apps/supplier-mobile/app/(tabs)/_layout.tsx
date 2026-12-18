import { useState } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Modal, Pressable, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';

function TabGlyph({ symbol, color }: { symbol: string; color: ColorValue }) {
  return <Text style={{ fontSize: 18, color, fontWeight: '700' }}>{symbol}</Text>;
}

export default function SupplierTabsLayout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const quickActions = [
    { label: 'Add Tanker', sub: 'Register a new water tanker', route: '/fleet/add' as const },
    { label: 'Manage Drivers', sub: 'Add drivers & assign tankers', route: '/drivers' as const },
    { label: 'Earnings & Wallet', sub: 'View balance, cash & payouts', route: '/(tabs)/wallet' as const },
    { label: 'Partner Subscription', sub: 'Basic, Growth & Enterprise plans', route: '/subscription' as const },
    { label: 'KYC & Onboarding', sub: 'Check verification status', route: '/(auth)/onboarding' as const },
  ];

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.primary,
          tabBarInactiveTintColor: COLORS.muted,
          tabBarStyle: {
            borderTopColor: COLORS.border,
            backgroundColor: COLORS.surface,
            height: 62 + insets.bottom,
            paddingBottom: Math.max(8, insets.bottom),
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="dashboard"
          options={{
            title: 'Home',
            tabBarIcon: ({ color }) => <TabGlyph symbol="⌂" color={color} />,
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: 'Bookings',
            tabBarIcon: ({ color }) => <TabGlyph symbol="☰" color={color} />,
          }}
        />
        <Tabs.Screen
          name="quick-add"
          options={{
            title: '',
            tabBarIcon: () => (
              <View style={styles.plusBtn}>
                <Text style={styles.plusText}>+</Text>
              </View>
            ),
          }}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              setQuickMenuOpen(true);
            },
          }}
        />
        <Tabs.Screen
          name="fleet"
          options={{
            title: 'Tankers',
            tabBarIcon: ({ color }) => <TabGlyph symbol="🚚" color={color} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color }) => <TabGlyph symbol="👤" color={color} />,
          }}
        />
        <Tabs.Screen
          name="wallet"
          options={{
            href: null,
          }}
        />
      </Tabs>

      <Modal
        visible={quickMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickMenuOpen(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setQuickMenuOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: Math.max(20, insets.bottom + 12) }]} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Partner Quick Actions</Text>
            {quickActions.map((action) => (
              <Pressable
                key={action.label}
                style={styles.actionRow}
                onPress={() => {
                  setQuickMenuOpen(false);
                  router.push(action.route);
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.actionLabel}>{action.label}</Text>
                  <Text style={styles.actionSub}>{action.sub}</Text>
                </View>
                <Text style={styles.actionArrow}>→</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  plusBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  plusText: {
    color: COLORS.surface,
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 28,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 52, 86, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 6,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.navy,
    marginBottom: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navy,
  },
  actionSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  actionArrow: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
