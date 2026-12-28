import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Crosshair, Globe, Layers, Loader2, MapPin, Search } from 'lucide-react';
import { adminApi } from '../services/api';

export const INDORE_DEFAULT = {
  lat: 22.7196,
  lng: 75.8577,
  city: 'Indore',
  state: 'Madhya Pradesh',
  district: 'Indore',
};

export interface GeoPickedAddress {
  lat: number;
  lng: number;
  displayName?: string;
  state?: string;
  district?: string;
  city?: string;
  area?: string;
  village?: string;
  pincode?: string;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    state?: string;
    state_district?: string;
    county?: string;
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    neighbourhood?: string;
    road?: string;
    postcode?: string;
  };
}

/* ---------- Minimal Google Maps / Leaflet window types ---------- */
interface GoogleAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}
interface GoogleGeocoderResult {
  formatted_address?: string;
  address_components?: GoogleAddressComponent[];
}
interface GoogleMapInstance {
  setCenter: (pos: { lat: number; lng: number }) => void;
  setZoom: (z: number) => void;
  setMapTypeId: (id: string) => void;
  addListener: (event: string, cb: (e: { latLng: { lat: () => number; lng: () => number } }) => void) => void;
}
interface GoogleMarkerInstance {
  setPosition: (pos: { lat: number; lng: number }) => void;
  getPosition: () => { lat: () => number; lng: () => number };
  addListener: (event: string, cb: () => void) => void;
}
interface GoogleCircleInstance {
  setCenter: (pos: { lat: number; lng: number }) => void;
  setRadius: (meters: number) => void;
}
interface GoogleAutocompleteInstance {
  addListener: (event: string, cb: () => void) => void;
  getPlace: () => {
    formatted_address?: string;
    address_components?: GoogleAddressComponent[];
    geometry?: { location?: { lat: () => number; lng: () => number } };
  };
}
interface GoogleMapsNamespace {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => GoogleMapInstance;
    Marker: new (opts: Record<string, unknown>) => GoogleMarkerInstance;
    Circle: new (opts: Record<string, unknown>) => GoogleCircleInstance;
    Geocoder: new () => {
      geocode: (
        req: { location: { lat: number; lng: number } },
        cb: (results: GoogleGeocoderResult[] | null, status: string) => void
      ) => void;
    };
    places?: {
      Autocomplete: new (
        input: HTMLInputElement,
        opts?: Record<string, unknown>
      ) => GoogleAutocompleteInstance;
    };
  };
}

interface LeafletLayer {
  addTo: (map: LeafletMap) => LeafletLayer;
  remove: () => void;
}
interface LeafletMarker {
  addTo: (map: LeafletMap) => LeafletMarker;
  setLatLng: (latlng: [number, number]) => void;
  getLatLng: () => { lat: number; lng: number };
  on: (event: string, cb: () => void) => void;
}
interface LeafletCircle {
  addTo: (map: LeafletMap) => LeafletCircle;
  setLatLng: (latlng: [number, number]) => void;
  setRadius: (meters: number) => void;
}
interface LeafletMap {
  setView: (latlng: [number, number], zoom?: number) => void;
  on: (event: string, cb: (e: { latlng: { lat: number; lng: number } }) => void) => void;
  remove: () => void;
  invalidateSize: () => void;
}

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
    L?: {
      map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMap;
      tileLayer: (url: string, opts?: Record<string, unknown>) => LeafletLayer;
      marker: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletMarker;
      circle: (latlng: [number, number], opts?: Record<string, unknown>) => LeafletCircle;
      divIcon: (opts: Record<string, unknown>) => unknown;
    };
  }
}

let googlePromise: Promise<GoogleMapsNamespace> | null = null;
let loadedGoogleKey = '';

function loadGoogleMaps(apiKey: string): Promise<GoogleMapsNamespace> {
  if (window.google?.maps && loadedGoogleKey === apiKey) {
    return Promise.resolve(window.google);
  }
  if (googlePromise && loadedGoogleKey === apiKey) return googlePromise;

  loadedGoogleKey = apiKey;
  googlePromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('ts-google-maps-js');
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.id = 'ts-google-maps-js';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) resolve(window.google);
      else reject(new Error('Google Maps failed to initialize'));
    };
    script.onerror = () => reject(new Error('Could not load Google Maps script'));
    document.head.appendChild(script);
  });

  return googlePromise;
}

let leafletPromise: Promise<NonNullable<Window['L']>> | null = null;

function loadLeaflet(): Promise<NonNullable<Window['L']>> {
  if (typeof window !== 'undefined' && window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    const script = document.createElement('script');
    script.id = 'leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      if (window.L) resolve(window.L);
      else reject(new Error('Leaflet failed to initialize'));
    };
    script.onerror = () => reject(new Error('Failed to load map library'));
    document.body.appendChild(script);
  });
  return leafletPromise;
}

function parseGoogleComponents(
  lat: number,
  lng: number,
  components: GoogleAddressComponent[] = [],
  formatted?: string
): GeoPickedAddress {
  const find = (type: string) =>
    components.find((c) => c.types.includes(type))?.long_name || '';
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName: formatted,
    state: find('administrative_area_level_1'),
    district: find('administrative_area_level_2') || find('administrative_area_level_3'),
    city: find('locality') || find('administrative_area_level_2'),
    area:
      find('sublocality_level_1') ||
      find('sublocality') ||
      find('neighborhood') ||
      find('route') ||
      find('locality'),
    village: find('administrative_area_level_4'),
    pincode: find('postal_code'),
  };
}

function mapNominatimAddress(lat: number, lng: number, item: NominatimResult): GeoPickedAddress {
  const a = item.address ?? {};
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName: item.display_name,
    state: a.state || '',
    district: a.state_district || a.county || '',
    city: a.city || a.town || a.state_district || '',
    area: a.suburb || a.neighbourhood || a.road || a.town || a.village || '',
    village: a.village || '',
    pincode: a.postcode || '',
  };
}

async function nominatimReverse(lat: number, lng: number): Promise<GeoPickedAddress> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`
    );
    if (!res.ok) return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    const json = (await res.json()) as NominatimResult;
    return mapNominatimAddress(lat, lng, json);
  } catch {
    return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
  }
}

export function ServiceAreaMapPicker({
  lat = INDORE_DEFAULT.lat,
  lng = INDORE_DEFAULT.lng,
  radiusKm,
  onPick,
  gpsSignal = 0,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
  onPick: (picked: GeoPickedAddress) => void;
  gpsSignal?: number;
}) {
  const { data: settingsRes } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.admin.getSettings(),
    staleTime: 60_000,
  });

  const envKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const dbKey =
    typeof (settingsRes?.data as Record<string, unknown> | undefined)?.googleMapsApiKey === 'string'
      ? String((settingsRes?.data as Record<string, unknown>).googleMapsApiKey).trim()
      : '';
  const googleApiKey = envKey.trim() || dbKey;

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  // Refs for both engines
  const gMapRef = useRef<GoogleMapInstance | null>(null);
  const gMarkerRef = useRef<GoogleMarkerInstance | null>(null);
  const gCircleRef = useRef<GoogleCircleInstance | null>(null);
  const gGeocoderRef = useRef<{
    geocode: (
      req: { location: { lat: number; lng: number } },
      cb: (results: GoogleGeocoderResult[] | null, status: string) => void
    ) => void;
  } | null>(null);

  const lMapRef = useRef<LeafletMap | null>(null);
  const lMarkerRef = useRef<LeafletMarker | null>(null);
  const lCircleRef = useRef<LeafletCircle | null>(null);
  const lTileRef = useRef<LeafletLayer | null>(null);

  const [engine, setEngine] = useState<'none' | 'google' | 'fallback'>('none');
  const [layerMode, setLayerMode] = useState<'map' | 'satellite'>('map');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  const zoomForRadius = (r: number) => (r >= 40 ? 9 : r >= 20 ? 10 : r >= 8 ? 11 : 13);

  // Boot Google Maps if API key exists, otherwise Google-style fallback map (Indore default)
  useEffect(() => {
    let cancelled = false;
    const initLat = Number.isFinite(lat) ? lat : INDORE_DEFAULT.lat;
    const initLng = Number.isFinite(lng) ? lng : INDORE_DEFAULT.lng;

    const cleanup = () => {
      if (lMapRef.current) {
        lMapRef.current.remove();
        lMapRef.current = null;
        lMarkerRef.current = null;
        lCircleRef.current = null;
        lTileRef.current = null;
      }
      gMapRef.current = null;
      gMarkerRef.current = null;
      gCircleRef.current = null;
      gGeocoderRef.current = null;
    };

    const bootFallback = () => {
      loadLeaflet()
        .then((L) => {
          if (cancelled || !containerRef.current) return;
          cleanup();
          containerRef.current.innerHTML = '';

          const map = L.map(containerRef.current, { zoomControl: true });
          map.setView([initLat, initLng], zoomForRadius(radiusKm));
          const tiles = L.tileLayer(
            'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
            { maxZoom: 20, attribution: '&copy; Google Maps' }
          ).addTo(map);

          const pinIcon = L.divIcon({
            className: '',
            html: `<div style="width:28px;height:28px;border-radius:9999px;background:#064E3B;border:3px solid #fff;box-shadow:0 4px 12px rgba(2,38,28,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#34D399;"></div></div>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          });

          const marker = L.marker([initLat, initLng], { draggable: true, icon: pinIcon }).addTo(map);
          const circle = L.circle([initLat, initLng], {
            radius: Math.max(1, radiusKm) * 1000,
            color: '#059669',
            fillColor: '#10B981',
            fillOpacity: 0.18,
            weight: 2,
          }).addTo(map);

          const emit = async (nLat: number, nLng: number) => {
            marker.setLatLng([nLat, nLng]);
            circle.setLatLng([nLat, nLng]);
            const picked = await nominatimReverse(nLat, nLng);
            onPickRef.current(picked);
          };

          map.on('click', (e) => void emit(e.latlng.lat, e.latlng.lng));
          marker.on('dragend', () => {
            const p = marker.getLatLng();
            void emit(p.lat, p.lng);
          });

          lMapRef.current = map;
          lMarkerRef.current = marker;
          lCircleRef.current = circle;
          lTileRef.current = tiles;
          setEngine('fallback');
          setTimeout(() => map.invalidateSize(), 250);
        })
        .catch(() => undefined);
    };

    if (googleApiKey) {
      loadGoogleMaps(googleApiKey)
        .then((google) => {
          if (cancelled || !containerRef.current) return;
          cleanup();
          containerRef.current.innerHTML = '';

          const pos = { lat: initLat, lng: initLng };
          const map = new google.maps.Map(containerRef.current, {
            center: pos,
            zoom: zoomForRadius(radiusKm),
            mapTypeId: 'roadmap',
            fullscreenControl: true,
            streetViewControl: false,
            mapTypeControl: false,
          });
          const marker = new google.maps.Marker({
            position: pos,
            map,
            draggable: true,
          });
          const circle = new google.maps.Circle({
            map,
            center: pos,
            radius: Math.max(1, radiusKm) * 1000,
            strokeColor: '#059669',
            strokeOpacity: 0.9,
            strokeWeight: 2,
            fillColor: '#10B981',
            fillOpacity: 0.18,
          });
          const geocoder = new google.maps.Geocoder();

          const emitGoogle = (nLat: number, nLng: number) => {
            const nextPos = { lat: nLat, lng: nLng };
            marker.setPosition(nextPos);
            circle.setCenter(nextPos);
            geocoder.geocode({ location: nextPos }, (results, status) => {
              if (status === 'OK' && results && results[0]) {
                onPickRef.current(
                  parseGoogleComponents(
                    nLat,
                    nLng,
                    results[0].address_components,
                    results[0].formatted_address
                  )
                );
              } else {
                onPickRef.current({ lat: Number(nLat.toFixed(6)), lng: Number(nLng.toFixed(6)) });
              }
            });
          };

          map.addListener('click', (e) => emitGoogle(e.latLng.lat(), e.latLng.lng()));
          marker.addListener('dragend', () => {
            const p = marker.getPosition();
            emitGoogle(p.lat(), p.lng());
          });

          if (google.maps.places && searchInputRef.current) {
            const auto = new google.maps.places.Autocomplete(searchInputRef.current, {
              componentRestrictions: { country: 'in' },
              fields: ['address_components', 'formatted_address', 'geometry'],
            });
            auto.addListener('place_changed', () => {
              const place = auto.getPlace();
              const loc = place.geometry?.location;
              if (!loc) return;
              const nLat = loc.lat();
              const nLng = loc.lng();
              map.setCenter({ lat: nLat, lng: nLng });
              map.setZoom(zoomForRadius(radiusKm));
              marker.setPosition({ lat: nLat, lng: nLng });
              circle.setCenter({ lat: nLat, lng: nLng });
              setSearchQuery(place.formatted_address || '');
              onPickRef.current(
                parseGoogleComponents(nLat, nLng, place.address_components, place.formatted_address)
              );
            });
          }

          gMapRef.current = map;
          gMarkerRef.current = marker;
          gCircleRef.current = circle;
          gGeocoderRef.current = geocoder;
          setEngine('google');
        })
        .catch(() => bootFallback());
    } else {
      bootFallback();
    }

    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleApiKey]);

  // Switch Map / Satellite layers
  useEffect(() => {
    if (engine === 'google' && gMapRef.current) {
      gMapRef.current.setMapTypeId(layerMode === 'satellite' ? 'hybrid' : 'roadmap');
    } else if (engine === 'fallback' && window.L && lMapRef.current) {
      if (lTileRef.current) lTileRef.current.remove();
      const url =
        layerMode === 'satellite'
          ? 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'
          : 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';
      lTileRef.current = window.L.tileLayer(url, {
        maxZoom: 20,
        attribution: '&copy; Google Maps',
      }).addTo(lMapRef.current);
    }
  }, [layerMode, engine]);

  // Sync external lat/lng/radius updates
  useEffect(() => {
    if (engine === 'google' && gMarkerRef.current && gCircleRef.current) {
      const pos = { lat, lng };
      gMarkerRef.current.setPosition(pos);
      gCircleRef.current.setCenter(pos);
      gCircleRef.current.setRadius(Math.max(1, radiusKm) * 1000);
    } else if (engine === 'fallback' && lMarkerRef.current && lCircleRef.current) {
      lMarkerRef.current.setLatLng([lat, lng]);
      lCircleRef.current.setLatLng([lat, lng]);
      lCircleRef.current.setRadius(Math.max(1, radiusKm) * 1000);
    }
  }, [lat, lng, radiusKm, engine]);

  const panTo = (nLat: number, nLng: number) => {
    if (engine === 'google' && gMapRef.current) {
      gMapRef.current.setCenter({ lat: nLat, lng: nLng });
      gMapRef.current.setZoom(zoomForRadius(radiusKm));
    } else if (engine === 'fallback' && lMapRef.current) {
      lMapRef.current.setView([nLat, nLng], zoomForRadius(radiusKm));
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nLat = pos.coords.latitude;
        const nLng = pos.coords.longitude;
        panTo(nLat, nLng);
        if (engine === 'google' && gGeocoderRef.current) {
          gGeocoderRef.current.geocode({ location: { lat: nLat, lng: nLng } }, (results, status) => {
            if (status === 'OK' && results && results[0]) {
              onPickRef.current(
                parseGoogleComponents(
                  nLat,
                  nLng,
                  results[0].address_components,
                  results[0].formatted_address
                )
              );
            } else {
              onPickRef.current({ lat: Number(nLat.toFixed(6)), lng: Number(nLng.toFixed(6)) });
            }
            setLocating(false);
          });
        } else {
          const details = await nominatimReverse(nLat, nLng);
          onPickRef.current(details);
          setLocating(false);
        }
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (gpsSignal > 0) handleUseGps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsSignal]);

  const handleSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? searchQuery).trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      // 1. Primary: Photon (CORS-friendly OSM geocoder, biased around India / current pin)
      const photonRes = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lat=${lat}&lon=${lng}`
      );
      if (photonRes.ok) {
        const geo = (await photonRes.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: {
              osm_id?: number;
              name?: string;
              street?: string;
              locality?: string;
              district?: string;
              city?: string;
              county?: string;
              state?: string;
              postcode?: string;
              country?: string;
            };
          }>;
        };
        const mapped: NominatimResult[] = (geo.features ?? [])
          .filter((f) => Array.isArray(f.geometry?.coordinates))
          .map((f, idx) => {
            const [lonVal, latVal] = f.geometry!.coordinates!;
            const p = f.properties ?? {};
            const parts = [p.name, p.street, p.locality, p.city || p.district, p.state, p.postcode].filter(Boolean);
            return {
              place_id: p.osm_id ?? idx + 1,
              display_name: parts.join(', ') || q,
              lat: String(latVal),
              lon: String(lonVal),
              address: {
                road: p.street || p.name,
                suburb: p.locality,
                city: p.city || p.district,
                state_district: p.district || p.county,
                state: p.state,
                postcode: p.postcode,
              },
            };
          });
        if (mapped.length > 0) {
          setSearchResults(mapped);
          return;
        }
      }

      // 2. Fallback: Nominatim
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`
      );
      if (res.ok) setSearchResults((await res.json()) as NominatimResult[]);
      else setSearchResults([]);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (engine === 'google') return;
    const q = searchQuery.trim();
    if (q.length < 3) {
      if (q.length === 0) setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void handleSearch(q);
    }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, engine]);

  const selectResult = (item: NominatimResult) => {
    const nLat = Number(item.lat);
    const nLng = Number(item.lon);
    setSearchResults([]);
    setSearchQuery(item.display_name);
    panTo(nLat, nLng);
    onPickRef.current(mapNominatimAddress(nLat, nLng, item));
  };

  return (
    <div className="space-y-2.5">
      {/* Search + My Device Location */}
      <div className="relative flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && engine !== 'google') {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Search Indore landmark / area / pincode (e.g. Vijay Nagar, Indore)..."
            className="w-full rounded-xl border border-[#DCE6E2] bg-white py-2 pl-9 pr-20 text-xs"
          />
          {engine !== 'google' && (
            <button
              type="button"
              onClick={() => void handleSearch()}
              disabled={searching}
              className="absolute right-1.5 top-1 rounded-lg bg-[#064E3B] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#053E2F]"
            >
              {searching ? '...' : 'Search'}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-3 py-2 text-xs font-bold text-[#064E3B] transition hover:bg-[#D7F5E5]"
        >
          {locating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Crosshair className="h-3.5 w-3.5" />
          )}
          My Device Location
        </button>

        {searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-11 z-[400] max-h-56 overflow-y-auto rounded-xl border border-[#DCE6E2] bg-white p-1.5 shadow-xl">
            {searchResults.map((item) => (
              <button
                key={item.place_id}
                type="button"
                onClick={() => selectResult(item)}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[#EAFBF1]"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                <span className="text-slate-700">{item.display_name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Google Map Canvas */}
      <div className="relative overflow-hidden rounded-2xl border border-[#CBEAD9] bg-slate-100">
        <div ref={containerRef} className="h-64 w-full sm:h-72" />

        {/* Map / Satellite Toggle */}
        <div className="absolute left-3 top-3 z-[350] flex overflow-hidden rounded-xl border border-[#DCE6E2] bg-white shadow-sm">
          <button
            type="button"
            onClick={() => setLayerMode('map')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold transition ${
              layerMode === 'map'
                ? 'bg-[#064E3B] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-3 w-3" /> Map
          </button>
          <button
            type="button"
            onClick={() => setLayerMode('satellite')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold transition ${
              layerMode === 'satellite'
                ? 'bg-[#064E3B] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Globe className="h-3 w-3" /> Satellite
          </button>
        </div>

        {/* Live Coordinates & Radius Badge */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[350] rounded-full border border-[#CBEAD9] bg-white/95 px-3 py-1 text-[11px] font-bold text-[#064E3B] shadow">
          {lat.toFixed(4)}, {lng.toFixed(4)} · {radiusKm} KM Radius
        </div>
      </div>

      <p className="text-[11px] font-medium text-slate-500">
        * Google Maps (Default: Indore, MP): Search location, use device GPS, or click / drag pin
        marker to set exact geofenced coverage radius.
      </p>
    </div>
  );
}
