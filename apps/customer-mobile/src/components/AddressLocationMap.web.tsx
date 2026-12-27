import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

interface AddressLocationMapProps {
  latitude: number;
  longitude: number;
  onChangeCoordinates: (coords: [number, number]) => void;
}

interface GMapLatLngEvent {
  latLng?: { lat: () => number; lng: () => number };
}

interface GMapInstance {
  setCenter: (pos: { lat: number; lng: number }) => void;
  addListener: (ev: string, cb: (e: GMapLatLngEvent) => void) => void;
}

interface GMarkerInstance {
  setPosition: (pos: { lat: number; lng: number }) => void;
  addListener: (ev: string, cb: (e: GMapLatLngEvent) => void) => void;
}

interface GoogleMapsGlobal {
  google?: {
    maps?: {
      Map: new (
        el: unknown,
        opts: {
          center: { lat: number; lng: number };
          zoom: number;
          mapTypeControl?: boolean;
          streetViewControl?: boolean;
          fullscreenControl?: boolean;
        }
      ) => GMapInstance;
      Marker: new (opts: {
        position: { lat: number; lng: number };
        map: unknown;
        draggable?: boolean;
      }) => GMarkerInstance;
    };
  };
  document?: {
    createElement: (tag: string) => {
      src: string;
      async: boolean;
      defer: boolean;
      onload: (() => void) | null;
      onerror: (() => void) | null;
    };
    head: { appendChild: (el: unknown) => void };
  };
}

let googleScriptPromise: Promise<boolean> | null = null;

function loadGoogleMapsJs(apiKey: string): Promise<boolean> {
  const g = globalThis as unknown as GoogleMapsGlobal;
  if (!apiKey || !g.document) return Promise.resolve(false);
  if (g.google?.maps) return Promise.resolve(true);
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve) => {
    const script = g.document!.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(g.google?.maps));
    script.onerror = () => resolve(false);
    g.document!.head.appendChild(script);
  });
  return googleScriptPromise;
}

export function AddressLocationMap({
  latitude,
  longitude,
  onChangeCoordinates,
}: AddressLocationMapProps) {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
  const containerRef = useRef<unknown>(null);
  const mapRef = useRef<GMapInstance | null>(null);
  const markerRef = useRef<GMarkerInstance | null>(null);
  const onChangeRef = useRef(onChangeCoordinates);
  onChangeRef.current = onChangeCoordinates;

  const [jsReady, setJsReady] = useState(false);

  useEffect(() => {
    let active = true;
    if (!apiKey) return;
    void loadGoogleMapsJs(apiKey).then((ok) => {
      if (active && ok) setJsReady(true);
    });
    return () => {
      active = false;
    };
  }, [apiKey]);

  useEffect(() => {
    const g = globalThis as unknown as GoogleMapsGlobal;
    if (!jsReady || !containerRef.current || !g.google?.maps || mapRef.current) return;
    const center = { lat: latitude, lng: longitude };
    const map = new g.google.maps.Map(containerRef.current, {
      center,
      zoom: 16,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
    });
    const marker = new g.google.maps.Marker({
      position: center,
      map,
      draggable: true,
    });
    map.addListener('click', (e: GMapLatLngEvent) => {
      if (!e.latLng) return;
      const lat = e.latLng.lat();
      const lng = e.latLng.lng();
      marker.setPosition({ lat, lng });
      onChangeRef.current([lng, lat]);
    });
    marker.addListener('dragend', (e: GMapLatLngEvent) => {
      if (!e.latLng) return;
      onChangeRef.current([e.latLng.lng(), e.latLng.lat()]);
    });
    mapRef.current = map;
    markerRef.current = marker;
  }, [jsReady, latitude, longitude]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    const pos = { lat: latitude, lng: longitude };
    mapRef.current.setCenter(pos);
    markerRef.current.setPosition(pos);
  }, [latitude, longitude]);

  if (jsReady) {
    return (
      <View style={styles.container}>
        <div
          ref={(el) => {
            containerRef.current = el;
          }}
          style={{ width: '100%', height: '100%' }}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <iframe
        title="Delivery Location Google Map"
        src={`https://maps.google.com/maps?q=${latitude},${longitude}&z=16&output=embed`}
        style={{ width: '100%', height: '100%', border: 0 }}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
});
