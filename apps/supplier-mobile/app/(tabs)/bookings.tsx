import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiClientError } from '@tankerseva/api-client';
import { ActionButton, Card } from '../../src/components/Ui';
import { supplierApi } from '../../src/services/api';
import { connectSupplierOfferSocket } from '../../src/services/offerNotifications';
import { COLORS } from '../../src/theme/colors';

interface OfferRecord {
  _id: string;
  expiresAt?: string;
  bookingItemId: { _id: string; waterCategory: string; capacityLiters: number };
  bookingId: {
    bookingCode: string;
    deliveryAddress?: { houseOrFlat?: string; contactName?: string; contactMobile?: string };
  };
}

export default function SupplierBookingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedDriverByOffer, setSelectedDriverByOffer] = useState<Record<string, string>>({});
  const [etaMinutesByOffer, setEtaMinutesByOffer] = useState<Record<string, string>>({});

  const { data: dashRes } = useQuery({
    queryKey: ['supplier-dashboard'],
    queryFn: () => supplierApi.suppliers.getDashboard(),
  });

  const { data: offersRes } = useQuery({
    queryKey: ['sup-offers'],
    queryFn: () => supplierApi.suppliers.listIncomingOffers(),
    refetchInterval: 8_000,
  });

  const { data: itemsRes } = useQuery({
    queryKey: ['sup-items'],
    queryFn: () => supplierApi.suppliers.listSupplierBookings(),
  });

  const { data: tankersRes } = useQuery({
    queryKey: ['sup-tankers'],
    queryFn: () => supplierApi.suppliers.listTankers(),
  });

  const { data: driversRes } = useQuery({
    queryKey: ['sup-drivers'],
    queryFn: () => supplierApi.suppliers.listDrivers(),
  });

  useEffect(() => {
    const supplierId = dashRes?.data.profile.id;
    if (!supplierId) return;
    let cleanup: (() => void) | undefined;
    void connectSupplierOfferSocket(supplierId, () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-offers'] });
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup?.();
  }, [dashRes?.data.profile.id, queryClient]);

  const acceptMutation = useMutation({
    mutationFn: ({
      itemId,
      tankerId,
      driverId,
      estimatedArrivalMinutes,
    }: {
      itemId: string;
      tankerId: string;
      driverId?: string;
      estimatedArrivalMinutes?: number;
    }) =>
      supplierApi.suppliers.acceptOffer(itemId, {
        tankerId,
        driverId,
        estimatedArrivalMinutes,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sup-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['sup-items'] });
      void queryClient.invalidateQueries({ queryKey: ['sup-tankers'] });
    },
    onError: (err) =>
      Alert.alert('Cannot Accept', err instanceof ApiClientError ? err.message : 'Failed to accept'),
  });

  const rejectMutation = useMutation({
    mutationFn: (itemId: string) => supplierApi.suppliers.rejectOffer(itemId, 'Unavailable right now'),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['sup-offers'] }),
  });

  const offers = (offersRes?.data as OfferRecord[]) ?? [];
  const tankers = tankersRes?.data ?? [];
  const drivers = driversRes?.data ?? [];
  const items = itemsRes?.data ?? [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.heading}>Incoming Booking Alerts</Text>
      {offers.length === 0 ? (
        <Card><Text style={styles.muted}>No pending booking offers. Keep status Online to receive ring alerts.</Text></Card>
      ) : (
        offers.map((offer) => {
          const matchingTanker = tankers.find(
            (t) =>
              t.status === 'AVAILABLE' &&
              t.capacityLiters === offer.bookingItemId.capacityLiters &&
              t.waterEligibility.includes(offer.bookingItemId.waterCategory as never)
          );
          const itemId = offer.bookingItemId._id;
          const chosenDriver = selectedDriverByOffer[itemId] ?? matchingTanker?.assignedDriverId;
          const etaVal = etaMinutesByOffer[itemId] ?? '35';

          return (
            <Card key={offer._id} style={{ borderColor: COLORS.secondary, borderWidth: 1.5 }}>
              <Text style={styles.code}>{offer.bookingId?.bookingCode} — New Request</Text>
              <Text style={styles.muted}>
                {offer.bookingItemId.waterCategory} · {offer.bookingItemId.capacityLiters}L
              </Text>
              <Text style={styles.muted}>
                Customer: {offer.bookingId?.deliveryAddress?.contactName} · {offer.bookingId?.deliveryAddress?.houseOrFlat}
              </Text>

              {drivers.length > 0 && (
                <View style={{ marginTop: 8 }}>
                  <Text style={styles.smallLabel}>Assign Driver (1 active booking per driver):</Text>
                  <View style={styles.driverRow}>
                    {drivers.map((d) => (
                      <Pressable
                        key={d.id}
                        onPress={() => setSelectedDriverByOffer((p) => ({ ...p, [itemId]: d.id }))}
                        style={[styles.driverChip, chosenDriver === d.id && styles.driverChipActive]}
                      >
                        <Text style={[styles.driverChipText, chosenDriver === d.id && { color: '#FFF' }]}>
                          {d.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              <Text style={styles.smallLabel}>Estimated Arrival Time (mins):</Text>
              <TextInput
                value={etaVal}
                onChangeText={(txt) => setEtaMinutesByOffer((p) => ({ ...p, [itemId]: txt }))}
                keyboardType="number-pad"
                style={styles.input}
                placeholder="ETA in minutes (e.g. 35)"
              />

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label={matchingTanker ? `Accept (${matchingTanker.vehicleNumber})` : 'No Free Tanker'}
                    disabled={!matchingTanker || acceptMutation.isPending}
                    variant="secondary"
                    onPress={() =>
                      matchingTanker &&
                      acceptMutation.mutate({
                        itemId,
                        tankerId: matchingTanker.id,
                        driverId: chosenDriver || undefined,
                        estimatedArrivalMinutes: Number(etaVal) || 35,
                      })
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ActionButton
                    label="Reject"
                    variant="danger"
                    onPress={() => rejectMutation.mutate(itemId)}
                  />
                </View>
              </View>
            </Card>
          );
        })
      )}

      <Text style={styles.heading}>Assigned Deliveries</Text>
      {items.map((item) => {
        const rawId = item.id || (item as unknown as { _id: string })._id;
        return (
          <Card key={rawId}>
            <Text style={styles.code}>
              {item.waterCategory} · {item.capacityLiters}L
            </Text>
            <Text style={styles.muted}>Status: {item.status}</Text>
            <View style={{ marginTop: 8 }}>
              <ActionButton
                label="Open Delivery Execution"
                onPress={() => router.push(`/delivery/${rawId}`)}
              />
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginVertical: 10 },
  code: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  muted: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  smallLabel: { fontSize: 11, fontWeight: '700', color: COLORS.text, marginTop: 8, marginBottom: 4 },
  driverRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  driverChip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingVertical: 5, paddingHorizontal: 10 },
  driverChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  driverChipText: { fontSize: 11, fontWeight: '700', color: COLORS.text },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 8, backgroundColor: '#FFF', fontSize: 13 },
});
