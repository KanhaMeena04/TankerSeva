import Constants from 'expo-constants';
import * as Location from 'expo-location';

function getGoogleMapsKey(): string {
  const androidCfg = Constants.expoConfig?.android as
    | { config?: { googleMaps?: { apiKey?: string } } }
    | undefined;
  return (
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ||
    androidCfg?.config?.googleMaps?.apiKey ||
    'AIzaSyAdezYYmmFzsMWzbSYkr1UtHBan7HitQK0'
  );
}

export interface GeocodedPlace {
  title: string;
  formattedLine: string;
  city?: string;
  pincode?: string;
  coordinates?: [number, number];
}

export interface PlaceSuggestion {
  id: string;
  title: string;
  subtitle: string;
  fullText: string;
  placeId?: string;
  coordinates?: [number, number];
}

/**
 * Reverse-geocodes [longitude, latitude] using Google Maps Geocoding API first,
 * with Expo Location fallback so real street/area names always resolve.
 */
export async function reverseGeocodePlace(
  longitude: number,
  latitude: number
): Promise<GeocodedPlace | null> {
  const apiKey = getGoogleMapsKey();
  if (apiKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      const json = (await res.json()) as {
        status?: string;
        results?: Array<{
          formatted_address?: string;
          address_components?: Array<{ long_name: string; types: string[] }>;
        }>;
      };
      const top = json.results?.[0];
      if (json.status === 'OK' && top) {
        const comps = top.address_components ?? [];
        const findComp = (type: string) =>
          comps.find((c) => c.types.includes(type))?.long_name;
        const sublocality =
          findComp('sublocality_level_1') ||
          findComp('sublocality') ||
          findComp('neighborhood') ||
          findComp('locality');
        const city = findComp('locality') || findComp('administrative_area_level_2');
        const pincode = findComp('postal_code');
        return {
          title: sublocality || city || 'Pinned Location',
          formattedLine: top.formatted_address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
          city,
          pincode,
          coordinates: [longitude, latitude],
        };
      }
    } catch {
      // Fall through to Expo Location
    }
  }

  try {
    const rev = await Location.reverseGeocodeAsync({ latitude, longitude });
    const first = rev[0];
    if (first && (first.city || first.district || first.subregion || first.name)) {
      const title =
        first.district || first.subregion || first.name || first.city || 'Selected Location';
      const formattedLine = [
        first.street || first.name,
        first.district || first.subregion,
        first.city,
        first.region,
        first.postalCode,
      ]
        .filter(Boolean)
        .join(', ');
      return {
        title,
        formattedLine,
        city: first.city || first.subregion || first.district || undefined,
        pincode: first.postalCode || undefined,
        coordinates: [longitude, latitude],
      };
    }
  } catch {
    // Ignore
  }

  return null;
}

/**
 * Live autocomplete suggestions for areas, landmarks, and any city in India.
 * Uses Google Places Autocomplete with OpenStreetMap Nominatim fallback.
 */
export async function searchPlaceSuggestions(
  query: string,
  nearCoords?: [number, number]
): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const apiKey = getGoogleMapsKey();
  if (apiKey) {
    try {
      const locBias = nearCoords
        ? `&location=${nearCoords[1]},${nearCoords[0]}&radius=50000`
        : '';
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(q)}&components=country:in${locBias}&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      const json = (await res.json()) as {
        status?: string;
        predictions?: Array<{
          place_id: string;
          description: string;
          structured_formatting?: { main_text?: string; secondary_text?: string };
        }>;
      };
      if (json.status === 'OK' && (json.predictions?.length ?? 0) > 0) {
        return json.predictions!.slice(0, 6).map((p) => ({
          id: p.place_id,
          placeId: p.place_id,
          title: p.structured_formatting?.main_text || p.description.split(',')[0] || q,
          subtitle: p.structured_formatting?.secondary_text || p.description,
          fullText: p.description,
        }));
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  try {
    const viewbox = nearCoords
      ? `&viewbox=${nearCoords[0] - 0.5},${nearCoords[1] + 0.5},${nearCoords[0] + 0.5},${nearCoords[1] - 0.5}`
      : '';
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=6&addressdetails=1${viewbox}&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'TankerSevaApp/1.0' },
    });
    const rows = (await res.json()) as Array<{
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
    }>;
    if (Array.isArray(rows) && rows.length > 0) {
      return rows.map((r) => {
        const parts = r.display_name.split(',').map((s) => s.trim());
        return {
          id: String(r.place_id),
          title: parts[0] || q,
          subtitle: parts.slice(1, 4).join(', ') || r.display_name,
          fullText: r.display_name,
          coordinates: [Number(r.lon), Number(r.lat)],
        };
      });
    }
  } catch {
    // Ignore
  }

  return [];
}

/**
 * Resolves a selected suggestion to exact coordinates and address components.
 */
export async function resolvePlaceSuggestion(
  suggestion: PlaceSuggestion
): Promise<GeocodedPlace | null> {
  if (suggestion.coordinates) {
    const rev = await reverseGeocodePlace(suggestion.coordinates[0], suggestion.coordinates[1]);
    return (
      rev ?? {
        title: suggestion.title,
        formattedLine: suggestion.fullText,
        coordinates: suggestion.coordinates,
      }
    );
  }

  const apiKey = getGoogleMapsKey();
  if (suggestion.placeId && apiKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(suggestion.placeId)}&fields=geometry,formatted_address,address_component,name&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      const json = (await res.json()) as {
        status?: string;
        result?: {
          name?: string;
          formatted_address?: string;
          geometry?: { location?: { lat: number; lng: number } };
          address_components?: Array<{ long_name: string; types: string[] }>;
        };
      };
      const r = json.result;
      const loc = r?.geometry?.location;
      if (json.status === 'OK' && r && loc) {
        const comps = r.address_components ?? [];
        const findComp = (type: string) =>
          comps.find((c) => c.types.includes(type))?.long_name;
        return {
          title: r.name || suggestion.title,
          formattedLine: r.formatted_address || suggestion.fullText,
          city: findComp('locality') || findComp('administrative_area_level_2'),
          pincode: findComp('postal_code'),
          coordinates: [loc.lng, loc.lat],
        };
      }
    } catch {
      // Fall through to forward geocoding
    }
  }

  return searchAddressCoordinates(suggestion.fullText);
}

/**
 * Forward-geocodes any search query (area or any city) to [longitude, latitude].
 */
export async function searchAddressCoordinates(
  query: string,
  cityHint?: string
): Promise<GeocodedPlace | null> {
  const clean = query.trim();
  if (!clean) return null;

  const queriesToTry =
    cityHint && !clean.toLowerCase().includes(cityHint.toLowerCase())
      ? [clean, `${clean}, ${cityHint}`]
      : [clean];

  const apiKey = getGoogleMapsKey();
  for (const q of queriesToTry) {
    if (apiKey) {
      try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&components=country:IN&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url);
        const json = (await res.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            geometry?: { location?: { lat: number; lng: number } };
            address_components?: Array<{ long_name: string; types: string[] }>;
          }>;
        };
        const top = json.results?.[0];
        const loc = top?.geometry?.location;
        if (json.status === 'OK' && top && loc) {
          const comps = top.address_components ?? [];
          const findComp = (type: string) =>
            comps.find((c) => c.types.includes(type))?.long_name;
          return {
            title:
              findComp('sublocality_level_1') ||
              findComp('locality') ||
              clean,
            formattedLine: top.formatted_address || q,
            city: findComp('locality') || findComp('administrative_area_level_2'),
            pincode: findComp('postal_code'),
            coordinates: [loc.lng, loc.lat],
          };
        }
      } catch {
        // Continue to next fallback
      }
    }

    try {
      const results = await Location.geocodeAsync(q);
      if (results.length > 0) {
        const { longitude, latitude } = results[0];
        const place = await reverseGeocodePlace(longitude, latitude);
        return (
          place ?? {
            title: clean,
            formattedLine: q,
            coordinates: [longitude, latitude],
          }
        );
      }
    } catch {
      // Continue
    }
  }

  return null;
}
