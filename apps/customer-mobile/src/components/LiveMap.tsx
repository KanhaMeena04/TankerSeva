import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import { WebView } from 'react-native-webview';

interface LiveMapProps {
  latitude: number;
  longitude: number;
  title?: string;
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

export function LiveMap({ latitude, longitude, title = 'Water Tanker' }: LiveMapProps) {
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
      zoom: 15,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy'
    });
    marker = new google.maps.Marker({
      position: pos,
      map: map,
      title: ${JSON.stringify(title)}
    });
  }
  window.updateLivePin = function(lat, lng) {
    if (!map || !marker) return;
    var p = { lat: lat, lng: lng };
    marker.setPosition(p);
    map.panTo(p);
  };
</script>
<script async defer src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=initMap"></script>
</body>
</html>`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apiKey]
  );

  useEffect(() => {
    webRef.current?.injectJavaScript(`window.updateLivePin && window.updateLivePin(${latitude}, ${longitude}); true;`);
  }, [latitude, longitude]);

  return (
    <WebView
      ref={webRef}
      originWhitelist={['*']}
      source={{ html, baseUrl: 'https://tankerseva.com' }}
      style={[StyleSheet.absoluteFill, { backgroundColor: '#EAF6FC' }]}
      javaScriptEnabled
      domStorageEnabled
    />
  );
}
