import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme/colors';

interface AddressLocationMapProps {
  latitude: number;
  longitude: number;
  onChangeCoordinates: (coords: [number, number]) => void;
}

export function AddressLocationMap({
  latitude,
  longitude,
}: AddressLocationMapProps) {
  return (
    <View style={styles.container}>
      <View style={styles.gridOverlay} />
      <View style={styles.pinWrap}>
        <Ionicons name="location-sharp" size={40} color={COLORS.primary} />
      </View>
      <Text style={styles.badge}>LIVE DELIVERY PIN</Text>
      <Text style={styles.coords}>
        {latitude.toFixed(5)}, {longitude.toFixed(5)}
      </Text>
      <Pressable
        style={styles.mapLinkBtn}
        onPress={() => Linking.openURL(`https://www.google.com/maps?q=${latitude},${longitude}`)}
      >
        <Ionicons name="open-outline" size={14} color={COLORS.primary} />
        <Text style={styles.mapLinkText}>Verify Pin on Google Maps</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8F0EC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  gridOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderColor: 'rgba(1, 51, 40, 0.08)',
  },
  pinWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 8,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.6,
  },
  coords: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
    marginBottom: 10,
  },
  mapLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mapLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
