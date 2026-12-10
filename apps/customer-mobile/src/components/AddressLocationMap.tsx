import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { COLORS } from '../theme/colors';

interface AddressLocationMapProps {
  latitude: number;
  longitude: number;
  onChangeCoordinates: (coords: [number, number]) => void;
}

function hasAndroidGoogleMapsConfig(): boolean {
  const androidCfg = Constants.expoConfig?.android as
    | { config?: { googleMaps?: { apiKey?: string } } }
    | undefined;
  return Boolean(
    androidCfg?.config?.googleMaps?.apiKey || process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
  );
}

export function AddressLocationMap({
  latitude,
  longitude,
  onChangeCoordinates,
}: AddressLocationMapProps) {
  const mapRef = useRef<MapView | null>(null);
  const canRenderNativeMap = hasAndroidGoogleMapsConfig();

  useEffect(() => {
    if (!canRenderNativeMap || !mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      },
      300
    );
  }, [latitude, longitude, canRenderNativeMap]);

  if (!canRenderNativeMap) {
    return (
      <View style={styles.fallbackBox}>
        <Ionicons name="location" size={34} color={COLORS.primary} />
        <Text style={styles.fallbackTitle}>Live GPS Pin Selected</Text>
        <Text style={styles.fallbackCoords}>
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </Text>
        <Text style={styles.fallbackHint}>
          Use search or &quot;Use Current GPS Location&quot; below to update your pin.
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
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      }}
      showsUserLocation
      showsMyLocationButton={false}
      onPress={(e) => {
        const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
        onChangeCoordinates([lng, lat]);
      }}
    >
      <Marker
        draggable
        coordinate={{ latitude, longitude }}
        onDragEnd={(e) => {
          const { latitude: lat, longitude: lng } = e.nativeEvent.coordinate;
          onChangeCoordinates([lng, lat]);
        }}
      />
    </MapView>
  );
}

const styles = StyleSheet.create({
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF6FC',
    padding: 20,
  },
  fallbackTitle: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '800',
    color: '#123456',
  },
  fallbackCoords: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  fallbackHint: {
    marginTop: 6,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
});
