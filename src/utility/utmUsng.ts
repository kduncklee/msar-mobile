// Local WGS84 Latitude/Longitude to UTM and USNG (FGDC-STD-011-2001) conversion utilities.
// Uses the Snyder (USGS Professional Paper 1395) Transverse Mercator series expansion.

const WGS84_A = 6378137.0; // Semi-major axis in meters
const WGS84_F = 1 / 298.257223563; // Flattening
const WGS84_E2 = WGS84_F * (2 - WGS84_F); // First eccentricity squared
const WGS84_E4 = WGS84_E2 * WGS84_E2;
const WGS84_E6 = WGS84_E4 * WGS84_E2;
const WGS84_EP2 = WGS84_E2 / (1 - WGS84_E2); // Second eccentricity squared
const UTM_K0 = 0.9996; // Scale factor along central meridian

const LATITUDE_BANDS = 'CDEFGHJKLMNPQRSTUVWX';
const USNG_COL_SETS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'] as const;
const USNG_ROW_ODD = 'ABCDEFGHJKLMNPQRSTUV';
const USNG_ROW_EVEN = 'FGHJKLMNPQRSTUVABCDE';

export interface UTMCoordinate {
  zoneNumber: number;
  zoneBand: string;
  easting: number;
  northing: number;
  hemisphere: 'N' | 'S';
}

export interface USNGCoordinate {
  zoneNumber: number;
  zoneBand: string;
  gridSquare: string;
  easting: string;
  northing: string;
}

/**
 * Convert WGS84 latitude/longitude to UTM coordinates.
 * Returns null for coordinates outside valid UTM bounds (80°S to 84°N).
 */
export function latLonToUTM(lat: number, lon: number): UTMCoordinate | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -80 || lat > 84 || lon < -180 || lon > 180) {
    return null;
  }

  let zoneNumber = lon === 180 ? 60 : Math.floor((lon + 180) / 6) + 1;

  // Special UTM zone for southwestern Norway
  if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) {
    zoneNumber = 32;
  }
  // Special UTM zones for Svalbard
  else if (lat >= 72 && lat <= 84) {
    if (lon >= 0 && lon < 9) {
      zoneNumber = 31;
    }
    else if (lon >= 9 && lon < 21) {
      zoneNumber = 33;
    }
    else if (lon >= 21 && lon < 33) {
      zoneNumber = 35;
    }
    else if (lon >= 33 && lon < 42) {
      zoneNumber = 37;
    }
  }

  const bandIndex = lat >= 72 ? 19 : Math.floor((lat + 80) / 8);
  const zoneBand = LATITUDE_BANDS[bandIndex];

  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;
  const centralMeridianDeg = (zoneNumber - 1) * 6 - 180 + 3;
  const centralMeridianRad = (centralMeridianDeg * Math.PI) / 180;

  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const tanLat = Math.tan(latRad);

  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const T = tanLat * tanLat;
  const C = WGS84_EP2 * cosLat * cosLat;
  const A = cosLat * (lonRad - centralMeridianRad);

  const M = WGS84_A * (
    (1 - WGS84_E2 / 4 - (3 * WGS84_E4) / 64 - (5 * WGS84_E6) / 256) * latRad
    - ((3 * WGS84_E2) / 8 + (3 * WGS84_E4) / 32 + (45 * WGS84_E6) / 1024) * Math.sin(2 * latRad)
    + ((15 * WGS84_E4) / 256 + (45 * WGS84_E6) / 1024) * Math.sin(4 * latRad)
    - ((35 * WGS84_E6) / 3072) * Math.sin(6 * latRad)
  );

  const A2 = A * A;
  const A3 = A2 * A;
  const A4 = A2 * A2;
  const A5 = A4 * A;
  const A6 = A4 * A2;

  const easting = UTM_K0 * N * (
    A
    + ((1 - T + C) * A3) / 6
    + ((5 - 18 * T + T * T + 72 * C - 58 * WGS84_EP2) * A5) / 120
  ) + 500000;

  let northing = UTM_K0 * (
    M
    + N * tanLat * (
      A2 / 2
      + ((5 - T + 9 * C + 4 * C * C) * A4) / 24
      + ((61 - 58 * T + T * T + 600 * C - 330 * WGS84_EP2) * A6) / 720
    )
  );

  const hemisphere: 'N' | 'S' = lat >= 0 ? 'N' : 'S';
  if (lat < 0) {
    northing += 10000000;
  }

  return {
    zoneNumber,
    zoneBand,
    easting,
    northing,
    hemisphere,
  };
}

/**
 * Convert WGS84 latitude/longitude to 10-digit (1-meter precision) USNG coordinates.
 * Returns null for coordinates outside valid UTM/USNG bounds (80°S to 84°N).
 */
export function latLonToUSNG(lat: number, lon: number): USNGCoordinate | null {
  const utm = latLonToUTM(lat, lon);
  if (!utm) {
    return null;
  }

  // USNG/MGRS coordinates truncate (floor) to the southwest corner of each 1m grid square.
  const eastingMeters = Math.floor(utm.easting);
  let northingMeters = Math.floor(utm.northing);
  if (utm.hemisphere === 'S' && northingMeters >= 10000000) {
    northingMeters = 9999999;
  }

  const colIndex = Math.floor(eastingMeters / 100000) - 1;
  const colSet = USNG_COL_SETS[(utm.zoneNumber - 1) % 3];
  const colLetter = colSet[colIndex];

  const rowIndex = Math.floor(northingMeters / 100000) % 20;
  const rowSet = utm.zoneNumber % 2 === 1 ? USNG_ROW_ODD : USNG_ROW_EVEN;
  const rowLetter = rowSet[rowIndex];

  if (!colLetter || !rowLetter) {
    return null;
  }

  const gridEasting = String(eastingMeters % 100000).padStart(5, '0');
  const gridNorthing = String(northingMeters % 100000).padStart(5, '0');

  return {
    zoneNumber: utm.zoneNumber,
    zoneBand: utm.zoneBand,
    gridSquare: `${colLetter}${rowLetter}`,
    easting: gridEasting,
    northing: gridNorthing,
  };
}

/** Format UTM coordinates (e.g. "11S 340217E 3774166N") */
export function formatUTM(lat: number, lon: number): string {
  const utm = latLonToUTM(lat, lon);
  if (!utm) {
    return 'Unavailable';
  }
  const easting = Math.round(utm.easting);
  const northing = Math.round(utm.northing);
  return `${utm.zoneNumber}${utm.zoneBand} ${easting}E ${northing}N`;
}

/** Format 10-digit USNG coordinates (e.g. "11S LT 40217 74166") */
export function formatUSNG(lat: number, lon: number): string {
  const usng = latLonToUSNG(lat, lon);
  if (!usng) {
    return 'Unavailable';
  }
  return `${usng.zoneNumber}${usng.zoneBand} ${usng.gridSquare} ${usng.easting} ${usng.northing}`;
}
