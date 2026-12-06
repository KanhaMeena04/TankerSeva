import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme/colors';

interface LiveMapProps {
  latitude: number;
  longitude: number;
  title?: string;
}

export function LiveMap({ latitude, longitude, title = 'Water Tanker' }: LiveMapProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.badge}>WEB MAP PREVIEW</Text>
      <Text style={styles.heading}>{title}</Text>
      <Text style={styles.coords}>
        Lat: {latitude.toFixed(5)} · Lng: {longitude.toFixed(5)}
      </Text>
      <Pressable
        style={styles.btn}
        onPress={() =>
          Linking.openURL(`https://www.google.com/maps?q=${latitude},${longitude}`)
        }
      >
        <Text style={styles.btnText}>Open in Google Maps</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.sand,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  badge: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.secondary,
    letterSpacing: 1,
    marginBottom: 8,
  },
  heading: { fontSize: 20, fontWeight: '800', color: COLORS.primary },
  coords: { fontSize: 14, color: COLORS.text, marginTop: 6 },
  btn: {
    marginTop: 16,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
