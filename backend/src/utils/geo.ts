/**
 * Calculates Haversine distance in kilometers between two GeoJSON [lon, lat] coordinate pairs.
 */
export function calculateDistanceKm(
  pointA: [number, number],
  pointB: [number, number]
): number {
  const [lon1, lat1] = pointA;
  const [lon2, lat2] = pointB;
  const earthRadiusKm = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusKm * c * 100) / 100;
}

/**
 * Ray-casting point-in-polygon check for GeoJSON Polygon coordinates [[[lon, lat], ...]].
 */
export function isPointInGeoPolygon(
  point: [number, number],
  polygonRings: number[][][]
): boolean {
  if (!polygonRings.length || polygonRings[0].length < 3) return false;
  const ring = polygonRings[0];
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
