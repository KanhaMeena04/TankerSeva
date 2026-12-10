import * as Location from 'expo-location';

const GOOGLE_MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

export interface GeocodedPlace {
  title: string;
  formattedLine: string;
  city?: string;
  pincode?: string;
  coordinates?: [number, number];
}

/**
 * Reverse-geocodes [longitude, latitude] using Expo Location first,
 * with Google Maps Geocoding API fallback so real street/area names always resolve.
 */
export async function reverseGeocodePlace(
  longitude: number,
  latitude: number
): Promise<GeocodedPlace | null> {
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
    // Fall through to Google Geocoding API
  }

  if (GOOGLE_MAPS_KEY) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${encodeURIComponent(GOOGLE_MAPS_KEY)}`;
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
      // Ignore network errors and fallback cleanly
    }
  }

  return null;
}

/**
 * Forward-geocodes a search query to [longitude, latitude] using Expo Location
 * with Google Maps Geocoding API fallback.
 */
export async function searchAddressCoordinates(
  query: string,
  cityHint?: string
): Promise<GeocodedPlace | null> {
  const fullQuery = cityHint ? `${query.trim()}, ${cityHint}` : query.trim();
  if (!fullQuery) return null;

  try {
    const results = await Location.geocodeAsync(fullQuery);
    if (results.length > 0) {
      const { longitude, latitude } = results[0];
      const place = await reverseGeocodePlace(longitude, latitude);
      return (
        place ?? {
          title: query.trim(),
          formattedLine: fullQuery,
          coordinates: [longitude, latitude],
        }
      );
    }
  } catch {
    // Fall through to Google Geocoding API
  }

  if (GOOGLE_MAPS_KEY) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(fullQuery)}&key=${encodeURIComponent(GOOGLE_MAPS_KEY)}`;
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
            query.trim(),
          formattedLine: top.formatted_address || fullQuery,
          city: findComp('locality') || findComp('administrative_area_level_2'),
          pincode: findComp('postal_code'),
          coordinates: [loc.lng, loc.lat],
        };
      }
    } catch {
      // Ignore network errors
    }
  }

  return null;
}
