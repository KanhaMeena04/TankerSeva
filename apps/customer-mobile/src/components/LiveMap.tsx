import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { COLORS } from '../theme/colors';

interface LiveMapProps {
  latitude: number;
  longitude: number;
  title?: string;
}

function hasAndroidGoogleMapsConfig(): boolean {
  const androidCfg = Constants.expoConfig?.android as
    | { config?: { googleMaps?: { apiKey?: string } } }
    | undefined;
  return Boolean(
    androidCfg?.config?.googleMaps?.apiKey || process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
  );
}

export function LiveMap({ latitude, longitude, title = 'Water Tanker' }: LiveMapProps) {
  const mapRef = useRef<MapView | null>(null);
  const canRenderNativeMap = hasAndroidGoogleMapsConfig();

  useEffect(() => {
    if (!canRenderNativeMap || !mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: 0.03,
        longitudeDelta: 0.03,
      },
      300
    );
  }, [latitude, longitude, canRenderNativeMap]);

  if (!canRenderNativeMap) {
    return (
      <View style={styles.fallback}>
        <Ionicons name="navigate-circle" size={38} color={COLORS.primary} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.coords}>
          Live GPS: {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </Text>
      </View>
    );
  }

  return (
    <MapView
      ref={mapRef}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude,
        longitude,
        latitudeDelta: 0.03,
        longitudeDelta: 0.03,
      }}
    >
      <Marker coordinate={{ latitude, longitude }} title={title} />
    </MapView>
  );
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF6FC',
    padding: 16,
  },
  title: { marginTop: 6, fontSize: 14, fontWeight: '800', color: '#123456' },
  coords: { marginTop: 4, fontSize: 12, fontWeight: '700', color: COLORS.primary },
});
