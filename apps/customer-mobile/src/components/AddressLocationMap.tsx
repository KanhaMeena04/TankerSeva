import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

interface AddressLocationMapProps {
  latitude: number;
  longitude: number;
  onChangeCoordinates: (coords: [number, number]) => void;
}

function getGoogleMapsApiKey(): string {
  const androidCfg = Constants.expoConfig?.android as
    | { config?: { googleMaps?: { apiKey?: string } } }
    | undefined;
  return (
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ||
    androidCfg?.config?.googleMaps?.apiKey ||
    'AIzaSyAdezYYmmFzsMWzbSYkr1UtHBan7HitQK0'
  );
}

export function AddressLocationMap({
  latitude,
  longitude,
  onChangeCoordinates,
}: AddressLocationMapProps) {
  const webRef = useRef<WebView | null>(null);
  const apiKey = getGoogleMapsApiKey();

  const html = useMemo(
    () => `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #EAF6FC; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  var map, marker;
  function initMap() {
    var pos = { lat: ${latitude}, lng: ${longitude} };
    map = new google.maps.Map(document.getElementById('map'), {
      center: pos,
      zoom: 16,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy'
    });
    marker = new google.maps.Marker({
      position: pos,
      map: map,
      draggable: true
    });
    marker.addListener('dragend', function(e) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
    });
    map.addListener('click', function(e) {
      marker.setPosition(e.latLng);
      map.panTo(e.latLng);
      window.ReactNativeWebView.postMessage(JSON.stringify({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
    });
  }
  window.updatePin = function(lat, lng) {
    if (!map || !marker) return;
    var p = { lat: lat, lng: lng };
    marker.setPosition(p);
    map.panTo(p);
  };
</script>
<script async defer src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=initMap"></script>
</body>
</html>`,
    // Only build initial HTML once per mount; subsequent coord updates use updatePin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apiKey]
  );

  useEffect(() => {
    webRef.current?.injectJavaScript(`window.updatePin && window.updatePin(${latitude}, ${longitude}); true;`);
  }, [latitude, longitude]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const parsed = JSON.parse(event.nativeEvent.data) as { lat?: number; lng?: number };
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        onChangeCoordinates([parsed.lng, parsed.lat]);
      }
    } catch {
      // ignore malformed message
    }
  };

  return (
    <WebView
      ref={webRef}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://tankerseva.com' }}
      style={[StyleSheet.absoluteFill, { backgroundColor: '#EAF6FC' }]}
      javaScriptEnabled
      domStorageEnabled
      onMessage={handleMessage}
    />
  );
}
