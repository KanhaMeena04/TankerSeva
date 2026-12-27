import { useState, type ComponentProps } from 'react';
import { Tabs } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { QuickBidSheet } from '../../src/components/QuickBidSheet';
import { COLORS } from '../../src/theme/colors';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const LEFT_TABS = ['dashboard', 'bookings'] as const;
const RIGHT_TABS = ['fleet', 'profile'] as const;

function TabIcon({
  routeName,
  focused,
  color,
}: {
  routeName: string;
  focused: boolean;
  color: string;
}) {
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
        color={color}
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
  onOpenIncome,
}: TabBarProps & { bottomInset: number; onOpenIncome: () => void }) {
  const renderTab = (routeName: string) => {
    const route = state.routes.find((r) => r.name === routeName);
    if (!route) return null;
    const routeIndex = state.routes.findIndex((r) => r.key === route.key);
    const isFocused = state.index === routeIndex;
    const options = descriptors[route.key]?.options;
    const label =
      typeof options?.title === 'string' && options.title.length > 0
        ? options.title
        : route.name;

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

    const tint = isFocused ? COLORS.navy : '#64748B';

    return (
      <Pressable
        key={route.key}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        onPress={onPress}
        style={styles.tabItem}
      >
        <View style={styles.tabPill}>
          <View
            style={[
              styles.iconCircle,
              isFocused && styles.iconCircleActive,
              { borderRadius: 999, overflow: 'hidden' },
            ]}
          >
            <TabIcon routeName={route.name} focused={isFocused} color={tint} />
          </View>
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
  };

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
        {LEFT_TABS.map(renderTab)}

        {/* Center raised + Income button (always rendered between Bookings and Tankers) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Income"
          onPress={onOpenIncome}
          style={({ pressed }) => [styles.centerTabSlot, pressed && { opacity: 0.88 }]}
        >
          <View style={styles.plusHalo}>
            <View style={styles.plusBtn}>
              <Ionicons name="add" size={30} color={"#FFFFFF"} />
            </View>
          </View>
          <Text style={styles.centerLabel}>Income</Text>
        </Pressable>

        {RIGHT_TABS.map(renderTab)}
      </View>
    </View>
  );
}

export default function SupplierTabsLayout() {
  const insets = useSafeAreaInsets();
  const [bidSheetOpen, setBidSheetOpen] = useState(false);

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
            onOpenIncome={() => setBidSheetOpen(true)}
          />
        )}
      >
        <Tabs.Screen name="dashboard" options={{ title: 'Home' }} />
        <Tabs.Screen name="bookings" options={{ title: 'Bookings' }} />
        <Tabs.Screen name="fleet" options={{ title: 'Tankers' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
        <Tabs.Screen name="wallet" options={{ href: null }} />
      </Tabs>
      <QuickBidSheet visible={bidSheetOpen} onClose={() => setBidSheetOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  tabBarOuter: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
    paddingHorizontal: 8,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    overflow: 'visible',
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
    overflow: 'visible',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    minWidth: 58,
    paddingHorizontal: 6,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleActive: {
    backgroundColor: '#D4AF37',
    borderRadius: 999,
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
    overflow: 'visible',
  },
  plusHalo: {
    position: 'absolute',
    top: -32,
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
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
    backgroundColor: '#123456',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: COLORS.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.32,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
      default: {
        boxShadow: '0px 4px 12px rgba(8, 120, 201, 0.32)',
      },
    }),
  },
  centerLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: COLORS.navy,
    marginTop: 32,
  },
});
