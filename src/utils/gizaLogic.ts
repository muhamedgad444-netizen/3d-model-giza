export const ORIGIN_GPS = { lat: 29.979167, lon: 31.1342, elevASL: 60.4 };

export const GIZA_BOUNDS = {
  minLat: 29.96,
  maxLat: 29.99,
  minLon: 31.115,
  maxLon: 31.15,
};

export const MONUMENT_GEOFENCE_RADII: Record<string, number> = {
  khufu: 150,
  khafre: 135,
  menkaure: 90,
  sphinx: 80,
};

export const DEFAULT_GEOFENCE_RADIUS = 110;

export function getMonumentGeofenceRadius(monumentId: string): number {
  return MONUMENT_GEOFENCE_RADII[monumentId] ?? DEFAULT_GEOFENCE_RADIUS;
}

const WGS84_A = 6378137.0;
const WGS84_E2 = 0.00669437999014;
const phi0 = (ORIGIN_GPS.lat * Math.PI) / 180;
const denom = 1 - WGS84_E2 * Math.sin(phi0) ** 2;
const M_RAD = (WGS84_A * (1 - WGS84_E2)) / Math.pow(denom, 1.5);
const N_RAD = WGS84_A / Math.sqrt(denom);
export const M_PER_DEG_LAT = (M_RAD * Math.PI) / 180;
export const M_PER_DEG_LON = (N_RAD * Math.cos(phi0) * Math.PI) / 180;

export function gpsToWorld(lat: number, lon: number): { x: number; z: number } {
  return {
    x: (lon - ORIGIN_GPS.lon) * M_PER_DEG_LON,
    z: (ORIGIN_GPS.lat - lat) * M_PER_DEG_LAT,
  };
}

export function worldToGps(x: number, z: number): { lat: number; lon: number } {
  return {
    lat: ORIGIN_GPS.lat - z / M_PER_DEG_LAT,
    lon: ORIGIN_GPS.lon + x / M_PER_DEG_LON,
  };
}

export function formatDMS(deg: number, pos: string, neg: string): string {
  const a = Math.abs(deg);
  const d = Math.floor(a);
  const mf = (a - d) * 60;
  const m = Math.floor(mf);
  const s = ((mf - m) * 60).toFixed(2).padStart(5, '0');
  return `${d}°${String(m).padStart(2, '0')}'${s}"${deg >= 0 ? pos : neg}`;
}

export function latLonToUTM36R(lat: number, lon: number): { easting: number; northing: number } {
  const k0 = 0.9996;
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180;
  const lam0 = (33 * Math.PI) / 180;
  const ep2 = WGS84_E2 / (1 - WGS84_E2);
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2;
  const C = ep2 * Math.cos(phi) ** 2;
  const A = Math.cos(phi) * (lam - lam0);
  const M =
    WGS84_A *
    ((1 - WGS84_E2 / 4 - (3 * WGS84_E2 ** 2) / 64 - (5 * WGS84_E2 ** 3) / 256) * phi -
      ((3 * WGS84_E2) / 8 + (3 * WGS84_E2 ** 2) / 32 + (45 * WGS84_E2 ** 3) / 1024) *
        Math.sin(2 * phi) +
      ((15 * WGS84_E2 ** 2) / 256 + (45 * WGS84_E2 ** 3) / 1024) * Math.sin(4 * phi) -
      ((35 * WGS84_E2 ** 3) / 3072) * Math.sin(6 * phi));
  return {
    easting:
      500000 +
      k0 *
        N *
        (A +
          ((1 - T + C) * A ** 3) / 6 +
          ((5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5) / 120),
    northing:
      k0 *
      (M +
        N *
          Math.tan(phi) *
          (A ** 2 / 2 +
            ((5 - T + 9 * C + 4 * C ** 2) * A ** 4) / 24 +
            ((61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6) / 720)),
  };
}

export function geodesicMetrics(
  p1: { lat: number; lon: number },
  p2: { lat: number; lon: number },
): { dist: number; bearing: number } {
  const lat1 = (p1.lat * Math.PI) / 180;
  const lat2 = (p2.lat * Math.PI) / 180;
  const dLat = lat2 - lat1;
  const dLon = ((p2.lon - p1.lon) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return {
    dist: 2 * ((M_RAD + N_RAD) / 2) * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)),
    bearing:
      ((Math.atan2(
        Math.sin(dLon) * Math.cos(lat2),
        Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon),
      ) *
        180) /
        Math.PI +
        360) %
      360,
  };
}

export interface MonumentGeoRef {
  id: string;
  lat: number;
  lon: number;
  geofenceRadius?: number;
}

export interface GeofenceMatch<T extends MonumentGeoRef = MonumentGeoRef> {
  monument: T;
  distance: number;
  radius: number;
}

export function findMonumentInGeofence<T extends MonumentGeoRef>(
  lat: number,
  lon: number,
  monuments: readonly T[],
): GeofenceMatch<T> | null {
  let best: GeofenceMatch<T> | null = null;
  let bestNorm = Infinity;
  for (const monument of monuments) {
    const radius = monument.geofenceRadius ?? getMonumentGeofenceRadius(monument.id);
    const { dist } = geodesicMetrics({ lat, lon }, monument);
    if (dist <= radius) {
      const norm = dist / radius;
      if (norm < bestNorm) {
        bestNorm = norm;
        best = { monument, distance: dist, radius };
      }
    }
  }
  return best;
}

export type GpsValidationResult =
  | { ok: true; lat: number; lon: number }
  | { ok: false; reason: 'syntax' | 'bounds'; lat?: number; lon?: number };

export function validateGizaGpsInput(raw: string): GpsValidationResult {
  const parts = raw
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
    return { ok: false, reason: 'syntax' };
  }
  const [lat, lon] = parts;
  if (
    lat < GIZA_BOUNDS.minLat ||
    lat > GIZA_BOUNDS.maxLat ||
    lon < GIZA_BOUNDS.minLon ||
    lon > GIZA_BOUNDS.maxLon
  ) {
    return { ok: false, reason: 'bounds', lat, lon };
  }
  return { ok: true, lat, lon };
}

export interface WeatherSample {
  temp: number;
  uv: number;
  wind: number;
  radiation: number;
}

export type ZoneHeatProfile = {
  key: 'sphinx_trench' | 'limestone_plaza' | 'menkaure_ridge' | 'plateau_general';
  multiplier: number;
};

export function getZoneHeatProfile(monumentId: string): ZoneHeatProfile {
  if (monumentId === 'sphinx' || monumentId === 'valleyKhafre') {
    return { key: 'sphinx_trench', multiplier: 1.35 };
  }
  if (
    monumentId === 'khufu' ||
    monumentId === 'khafre' ||
    monumentId === 'boatPit' ||
    monumentId === 'eastCem' ||
    monumentId === 'hemiunu'
  ) {
    return { key: 'limestone_plaza', multiplier: 1.25 };
  }
  if (monumentId === 'menkaure' || monumentId === 'panorama') {
    return { key: 'menkaure_ridge', multiplier: 1.0 };
  }
  return { key: 'plateau_general', multiplier: 1.1 };
}

export function computeCrowdLoad(solarHour: number): number {
  if (solarHour < 6.5 || solarHour > 18.0) return 8;
  // Morning tour-bus surge peaking 9:00–11:30 AM (centered at 10.25)
  const morningPeak = 84 * Math.exp(-Math.pow((solarHour - 10.25) / 1.45, 2));
  // Secondary afternoon wave centered at 14.5
  const afternoonWave = 42 * Math.exp(-Math.pow((solarHour - 14.5) / 1.9, 2));
  const baseDay = 12;
  return Math.max(0, Math.min(100, Math.round(baseDay + Math.max(morningPeak, afternoonWave))));
}

export function computeHeatStress(
  weather: WeatherSample,
  solarHour: number,
  zoneMultiplier: number,
): number {
  const solarFactor = Math.max(
    0,
    Math.sin(Math.max(0, Math.min(1, (solarHour - 5.5) / 13.0)) * Math.PI),
  );
  const effTemp = weather.temp - (1 - solarFactor) * 8.5;
  const effUv = weather.uv * (0.2 + 0.8 * solarFactor);
  const effRad = weather.radiation * solarFactor;

  const tempScore = Math.max(0, Math.min(100, ((effTemp - 16) / 26) * 100));
  const uvScore = Math.max(0, Math.min(100, (effUv / 11) * 100));
  const radScore = Math.max(0, Math.min(100, (effRad / 950) * 100));
  const windRelief = Math.min(18, Math.max(0, weather.wind * 0.65));

  const rawStress = (tempScore * 0.5 + uvScore * 0.3 + radScore * 0.2 - windRelief) * zoneMultiplier;
  return Math.max(0, Math.min(100, Math.round(rawStress)));
}

export interface ComfortEvaluation {
  score: number;
  crowdLoad: number;
  heatStress: number;
  level: 'green' | 'yellow' | 'red';
  zone: ZoneHeatProfile;
}

export function computeComfortScore(
  weather: WeatherSample,
  solarHour: number,
  monumentId: string,
): ComfortEvaluation {
  const zone = getZoneHeatProfile(monumentId);
  const crowdLoad = computeCrowdLoad(solarHour);
  const heatStress = computeHeatStress(weather, solarHour, zone.multiplier);
  const score = Math.max(
    0,
    Math.min(100, Math.round(100 - (0.55 * crowdLoad + 0.45 * heatStress))),
  );
  const level: 'green' | 'yellow' | 'red' =
    score >= 70 ? 'green' : score >= 45 ? 'yellow' : 'red';
  return { score, crowdLoad, heatStress, level, zone };
}

export function stepFlyAnimation(currentT: number, dt: number): number {
  return Math.min(1, currentT + dt * 1.85);
}
