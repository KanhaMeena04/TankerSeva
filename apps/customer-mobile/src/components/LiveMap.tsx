import { StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

interface LiveMapProps {
  latitude: number;
  longitude: number;
  title?: string;
}

export function LiveMap({ latitude, longitude, title = 'Water Tanker' }: LiveMapProps) {
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      region={{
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
