import { useEffect, useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';

interface LiveMapProps {
  latitude: number;
  longitude: number;
  title?: string;
}

export function LiveMap({ latitude, longitude, title = 'Water Tanker' }: LiveMapProps) {
  const mapRef = useRef<MapView | null>(null);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: 0.03,
        longitudeDelta: 0.03,
      },
      300
    );
  }, [latitude, longitude]);

  return (
    <MapView
      ref={mapRef}
      mapType={Platform.OS === 'android' ? 'none' : 'standard'}
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude,
        longitude,
        latitudeDelta: 0.03,
        longitudeDelta: 0.03,
      }}
    >
      <UrlTile
        urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maximumZ={19}
        flipY={false}
      />
      <Marker coordinate={{ latitude, longitude }} title={title} />
    </MapView>
  );
}
