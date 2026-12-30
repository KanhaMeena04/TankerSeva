import { useEffect, useState, type ComponentProps } from 'react';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { QuickBidSheet } from '../../src/components/QuickBidSheet';
import { supplierApi } from '../../src/services/api';
import {
  connectSupplierOfferSocket,
  registerSupplierPushToken,
  subscribeNotificationTap,
} from '../../src/services/offerNotifications';
import { startOrderRingLoop, stopOrderRingLoop } from '../../src/services/orderRingTone';
import { useSupplierAuthStore } from '../../src/store/authStore';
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
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const user = useSupplierAuthStore((s) => s.user);
  const [bidSheetOpen, setBidSheetOpen] = useState(false);
  const [dismissedOfferId, setDismissedOfferId] = useState<string | null>(null);

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
    enabled: Boolean(user),
    refetchInterval: 15000,
  });

  const { data: offersRes } = useQuery({
    queryKey: ['sup-offers'],
    queryFn: () => supplierApi.suppliers.listIncomingOffers(),
    enabled: Boolean(user),
    refetchInterval: 6000,
  });

  useEffect(() => {
    if (!user) return;
    void registerSupplierPushToken();
    let active = true;
    let cleanupTap: (() => void) | undefined;
    void subscribeNotificationTap(() => {
      if (!active) return;
      router.push('/(tabs)/bookings');
    }).then((fn) => {
      if (!active) {
        fn?.();
        return;
      }
      cleanupTap = fn;
    });
    return () => {
      active = false;
      cleanupTap?.();
    };
  }, [user, router]);

  useEffect(() => {
    const supplierId = dashRes?.data.profile.id;
    if (!supplierId) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void connectSupplierOfferSocket(supplierId, () => {
      if (!active) return;
      setDismissedOfferId(null);
      void queryClient.invalidateQueries({ queryKey: ['sup-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['supplier-dashboard'] });
    }).then((fn) => {
      if (!active) {
        fn?.();
        return;
      }
      cleanup = fn;
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, [dashRes?.data.profile.id, queryClient]);

  const offers = (offersRes?.data as Array<{
    _id?: string;
    id?: string;
    bookingId?: { bookingCode?: string; deliveryAddress?: { contactName?: string; houseOrFlat?: string; localityName?: string } };
    bookingItemId?: { capacityLiters?: number; waterCategory?: string };
  }>) ?? [];

  useEffect(() => {
    if (offers.length > 0) {
      void startOrderRingLoop();
    } else {
      stopOrderRingLoop();
    }
    return () => {
      stopOrderRingLoop();
    };
  }, [offers.length]);

  const firstOffer = offers[0];
  const firstOfferId = firstOffer ? String(firstOffer._id || firstOffer.id || '') : '';
  const isOnBookingsTab = pathname.includes('/bookings');
  const showHomeOfferPopup = Boolean(firstOffer && firstOfferId !== dismissedOfferId && !isOnBookingsTab);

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

      {/* Global Incoming Booking Popup (shows on Home & all other tabs too) */}
      <Modal
        visible={showHomeOfferPopup}
        transparent
        animationType="fade"
        onRequestClose={() => setDismissedOfferId(firstOfferId)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 380,
              borderRadius: 22,
              backgroundColor: '#FFFDF7',
              borderWidth: 1.5,
              borderColor: '#D4AF37',
              padding: 20,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="flash" size={20} color="#0F2752" />
                <Text style={{ fontSize: 17, fontWeight: '800', color: '#0F2752' }}>
                  New Booking Request!
                </Text>
              </View>
              <Pressable onPress={() => setDismissedOfferId(firstOfferId)} hitSlop={8}>
                <Ionicons name="close" size={20} color="#64748B" />
              </Pressable>
            </View>
            <Text style={{ fontSize: 14, fontWeight: '700', color: '#1E293B' }}>
              #{firstOffer?.bookingId?.bookingCode || 'NEW'} ·{' '}
              {(firstOffer?.bookingItemId?.capacityLiters ?? 3000).toLocaleString('en-IN')} L{' '}
              {firstOffer?.bookingItemId?.waterCategory || 'STANDARD'}
            </Text>
            <Text style={{ fontSize: 12.5, color: '#475569' }} numberOfLines={2}>
              {firstOffer?.bookingId?.deliveryAddress?.contactName || 'Customer'} —{' '}
              {[
                firstOffer?.bookingId?.deliveryAddress?.houseOrFlat,
                firstOffer?.bookingId?.deliveryAddress?.localityName,
              ]
                .filter(Boolean)
                .join(', ') || 'Delivery address ready'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <Pressable
                onPress={() => setDismissedOfferId(firstOfferId)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#475569' }}>Later</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setDismissedOfferId(firstOfferId);
                  router.push('/(tabs)/bookings');
                }}
                style={{
                  flex: 1.5,
                  paddingVertical: 12,
                  borderRadius: 12,
                  backgroundColor: '#0F2752',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>
                  View &amp; Accept →
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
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
