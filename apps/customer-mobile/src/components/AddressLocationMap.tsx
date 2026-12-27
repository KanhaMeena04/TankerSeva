import { useEffect, useRef } from 'react';
import { Platform, StyleSheet } from 'react-native';
import MapView, { Marker, UrlTile } from 'react-native-maps';

interface AddressLocationMapProps {
  latitude: number;
  longitude: number;
  onChangeCoordinates: (coords: [number, number]) => void;
}

export function AddressLocationMap({
  latitude,
  longitude,
  onChangeCoordinates,
}: AddressLocationMapProps) {
  const mapRef = useRef<MapView | null>(null);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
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
      <UrlTile
        urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maximumZ={19}
        flipY={false}
      />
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
