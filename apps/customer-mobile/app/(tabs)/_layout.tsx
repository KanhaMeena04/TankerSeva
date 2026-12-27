import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../src/theme/colors';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

type TabMeta = {
  routeName: string;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
};

const LEFT_TABS: TabMeta[] = [
  { routeName: 'home', label: 'Home', activeIcon: 'home', inactiveIcon: 'home-outline' },
  {
    routeName: 'bookings',
    label: 'Booking',
    activeIcon: 'calendar',
    inactiveIcon: 'calendar-outline',
  },
];

const RIGHT_TABS: TabMeta[] = [
  {
    routeName: 'tracking',
    label: 'Track',
    activeIcon: 'navigate',
    inactiveIcon: 'navigate-outline',
  },
  {
    routeName: 'profile',
    label: 'Profile',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
];

function RichBottomTabBar({ state, navigation }: TabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const currentRoute = state.routes[state.index]?.name;

  const renderTab = (tab: TabMeta) => {
    const focused = currentRoute === tab.routeName;
    const iconColor = focused ? COLORS.navy : '#64748B';
    return (
      <Pressable
        key={tab.routeName}
        accessibilityRole="button"
        accessibilityState={focused ? { selected: true } : {}}
        onPress={() => navigation.navigate(tab.routeName)}
        style={styles.tabBtn}
      >
        <View
          style={[
            styles.iconPill,
            focused && styles.iconPillActive,
            { borderRadius: 999, overflow: 'hidden' },
          ]}
        >
          <Ionicons
            name={focused ? tab.activeIcon : tab.inactiveIcon}
            size={21}
            color={iconColor}
          />
        </View>
        <Text style={[styles.tabLabel, focused && styles.tabLabelActive]} numberOfLines={1}>
          {tab.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={[styles.wrapper, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={styles.barSurface}>
        <View style={styles.sideGroup}>{LEFT_TABS.map(renderTab)}</View>

        {/* Center Spacer & Raised Diamond Plus Button -> Society Bulk Plans */}
        <View style={styles.centerSlot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Society Priority Plan"
            onPress={() => router.push('/societies')}
            style={({ pressed }) => [
              styles.centerTouchArea,
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <View style={styles.centerOuterHalo} />
            <View style={styles.diamondBtn}>
              <View style={styles.diamondInnerReset}>
                <Ionicons name="add" size={28} color="#FFFFFF" />
              </View>
            </View>
          </Pressable>
          <Text style={styles.centerLabel} numberOfLines={1}>
            Society
          </Text>
        </View>

        <View style={styles.sideGroup}>{RIGHT_TABS.map(renderTab)}</View>
      </View>
    </View>
  );
}

export default function CustomerTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <RichBottomTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: '#FFFFFF',
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', headerShown: false }} />
      <Tabs.Screen name="bookings" options={{ title: 'Booking', headerShown: false }} />
      <Tabs.Screen name="tracking" options={{ title: 'Track', headerShown: false }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', headerShown: false }} />
      <Tabs.Screen name="quick-book" options={{ href: null, headerShown: false }} />
      <Tabs.Screen name="notifications" options={{ href: null, title: 'Alerts' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 16,
  },
  barSurface: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 64,
    paddingHorizontal: 10,
  },
  sideGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    position: 'relative',
  },
  activeTopLine: {
    position: 'absolute',
    top: 0,
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.primary,
  },
  iconPill: {
    width: 38,
    height: 38,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: '#D4AF37',
    borderRadius: 999,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  tabLabelActive: {
    color: COLORS.navy,
    fontWeight: '800',
  },
  centerSlot: {
    width: 80,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    paddingBottom: 6,
  },
  centerTouchArea: {
    position: 'absolute',
    top: -26,
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerOuterHalo: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  diamondBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#123456',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#123456',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
      },
      android: { elevation: 10 },
      web: {
        boxShadow: '0 8px 18px rgba(18, 52, 86, 0.3)',
      },
    }),
  },
  diamondInnerReset: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#123456',
  },
});
