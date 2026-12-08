import { StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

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
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      region={{
        latitude,
        longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      }}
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
