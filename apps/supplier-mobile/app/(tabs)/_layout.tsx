import type { ComponentProps } from 'react';
import { useState } from 'react';
import { Tabs, useRouter } from 'expo-router';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS } from '../../src/theme/colors';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const VISIBLE_TABS = new Set(['dashboard', 'bookings', 'quick-add', 'fleet', 'profile']);

function TabIcon({ routeName, focused, color }: { routeName: string; focused: boolean; color: string }) {
  if (routeName === 'dashboard') {
    return <Ionicons name={focused ? 'home' : 'home-outline'} size={22} color={color} />;
  }
  if (routeName === 'bookings') {
    return <Ionicons name={focused ? 'calendar' : 'calendar-outline'} size={21} color={color} />;
  }
  if (routeName === 'fleet') {
    return (
      <MaterialCommunityIcons
        name={focused ? 'tanker-truck' : 'truck-outline'}
        size={23}
        color={focused ? color : '#D97706'}
      />
    );
  }
  if (routeName === 'profile') {
    return <Ionicons name={focused ? 'person' : 'person-outline'} size={22} color={color} />;
  }
  return <Ionicons name="ellipse-outline" size={20} color={color} />;
}

function SupplierTabBar({
  state,
  descriptors,
  navigation,
  bottomInset,
  onOpenQuickMenu,
}: TabBarProps & { bottomInset: number; onOpenQuickMenu: () => void }) {
  const routes = state.routes.filter((r) => VISIBLE_TABS.has(r.name));

  return (
    <View
      style={[
        styles.tabBarOuter,
        {
          paddingBottom: Math.max(10, bottomInset),
        },
      ]}
    >
      <View style={styles.tabBarRow}>
        {routes.map((route) => {
          const routeIndex = state.routes.findIndex((r) => r.key === route.key);
          const isFocused = state.index === routeIndex;
          const options = descriptors[route.key]?.options;
          const label =
            typeof options?.title === 'string' && options.title.length > 0
              ? options.title
              : route.name;

          if (route.name === 'quick-add') {
            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityLabel="Quick Actions"
                onPress={onOpenQuickMenu}
                style={styles.centerTabSlot}
              >
                <View style={styles.plusHalo}>
                  <View style={styles.plusBtn}>
                    <Ionicons name="add" size={30} color={COLORS.surface} />
                  </View>
                </View>
                <Text style={styles.centerLabel}>Quick</Text>
              </Pressable>
            );
          }

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const tint = isFocused ? COLORS.primary : '#475569';

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              onPress={onPress}
              style={styles.tabItem}
            >
              <View style={[styles.tabPill, isFocused && styles.tabPillActive]}>
                <TabIcon routeName={route.name} focused={isFocused} color={tint} />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: tint, fontWeight: isFocused ? '700' : '600' },
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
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
        }}
        tabBar={(props) => (
          <SupplierTabBar
            {...props}
            bottomInset={insets.bottom}
            onOpenQuickMenu={() => setQuickMenuOpen(true)}
          />
        )}
      >
        <Tabs.Screen name="dashboard" options={{ title: 'Home' }} />
        <Tabs.Screen name="bookings" options={{ title: 'Bookings' }} />
        <Tabs.Screen
          name="quick-add"
          options={{ title: 'Quick' }}
          listeners={{
            tabPress: (e) => {
              e.preventDefault();
              setQuickMenuOpen(true);
            },
          }}
        />
        <Tabs.Screen name="fleet" options={{ title: 'Tankers' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
        <Tabs.Screen name="wallet" options={{ href: null }} />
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
                <Ionicons name="arrow-forward" size={18} color={COLORS.primary} />
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  tabBarOuter: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderColor: '#E5EFF5',
    ...Platform.select({
      ios: {
        shadowColor: COLORS.navy,
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 14,
      },
      default: {
        boxShadow: '0px -4px 18px rgba(18, 52, 86, 0.08)',
      },
    }),
  },
  tabBarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    minHeight: 56,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    minWidth: 62,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabPillActive: {
    backgroundColor: '#E4F2FC',
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 14,
  },
  centerTabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 6,
  },
  plusHalo: {
    position: 'absolute',
    top: -32,
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: COLORS.navy,
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
      },
      android: {
        elevation: 8,
      },
      default: {
        boxShadow: '0px -2px 10px rgba(18, 52, 86, 0.08)',
      },
    }),
  },
  plusBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  centerLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: COLORS.primary,
    marginTop: 32,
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
});
