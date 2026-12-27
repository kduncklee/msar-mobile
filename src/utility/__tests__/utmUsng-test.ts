import { describe, expect, it } from '@jest/globals';
import { formatUSNG, formatUTM, latLonToUSNG, latLonToUTM } from '../utmUsng';

describe('latLonToUTM and formatUTM', () => {
  it('converts Washington Monument (Zone 18S)', () => {
    const utm = latLonToUTM(38.889484, -77.035279);
    expect(utm).not.toBeNull();
    expect(utm?.zoneNumber).toBe(18);
    expect(utm?.zoneBand).toBe('S');
    expect(utm?.hemisphere).toBe('N');
    expect(utm?.easting).toBeCloseTo(323479.845, 2);
    expect(utm?.northing).toBeCloseTo(4306481.425, 2);
    expect(formatUTM(38.889484, -77.035279)).toBe('18S 323480E 4306481N');
  });

  it('converts Malibu, CA (Zone 11S)', () => {
    const utm = latLonToUTM(34.025922, -118.779757);
    expect(utm).not.toBeNull();
    expect(utm?.zoneNumber).toBe(11);
    expect(utm?.zoneBand).toBe('S');
    expect(utm?.easting).toBeCloseTo(335683.282, 2);
    expect(utm?.northing).toBeCloseTo(3766458.486, 2);
    expect(formatUTM(34.025922, -118.779757)).toBe('11S 335683E 3766458N');
  });

  it('converts Golden Gate Bridge, San Francisco (Zone 10S)', () => {
    const utm = latLonToUTM(37.819929, -122.478255);
    expect(utm).not.toBeNull();
    expect(utm?.zoneNumber).toBe(10);
    expect(utm?.zoneBand).toBe('S');
    expect(utm?.easting).toBeCloseTo(545919.759, 2);
    expect(utm?.northing).toBeCloseTo(4185964.279, 2);
    expect(formatUTM(37.819929, -122.478255)).toBe('10S 545920E 4185964N');
  });

  it('converts Honolulu, HI (single-digit Zone 4Q)', () => {
    expect(formatUTM(21.306944, -157.858333)).toBe('4Q 618414E 2356547N');
  });

  it('converts Southern Hemisphere coordinates (Sydney Opera House, Zone 56H)', () => {
    const utm = latLonToUTM(-33.856784, 151.215297);
    expect(utm).not.toBeNull();
    expect(utm?.zoneNumber).toBe(56);
    expect(utm?.zoneBand).toBe('H');
    expect(utm?.hemisphere).toBe('S');
    expect(utm?.easting).toBeCloseTo(334900.261, 2);
    expect(utm?.northing).toBeCloseTo(6252290.522, 2);
    expect(formatUTM(-33.856784, 151.215297)).toBe('56H 334900E 6252291N');
  });

  it('handles Norway special zone 32V (Bergen)', () => {
    const utm = latLonToUTM(60.3913, 5.3221);
    expect(utm?.zoneNumber).toBe(32);
    expect(utm?.zoneBand).toBe('V');
    expect(utm?.easting).toBeCloseTo(297353.933, 2);
    expect(utm?.northing).toBeCloseTo(6700648.345, 2);
    expect(formatUTM(60.3913, 5.3221)).toBe('32V 297354E 6700648N');
  });

  it('handles Svalbard special zones 31X, 33X, 35X, 37X', () => {
    expect(latLonToUTM(78.0, 7.0)?.zoneNumber).toBe(31);
    expect(latLonToUTM(78.2232, 15.6267)?.zoneNumber).toBe(33);
    expect(latLonToUTM(78.0, 22.0)?.zoneNumber).toBe(35);
    expect(latLonToUTM(78.0, 35.0)?.zoneNumber).toBe(37);
    expect(formatUTM(78.2232, 15.6267)).toBe('33X 514279E 8683355N');
  });

  it('handles equator and antimeridian boundaries', () => {
    expect(formatUTM(0, 0)).toBe('31N 166021E 0N');
    expect(latLonToUTM(0, 180)?.zoneNumber).toBe(60);
    expect(latLonToUTM(0, -180)?.zoneNumber).toBe(1);
  });

  it('returns null / Unavailable for out-of-bounds polar or invalid coordinates', () => {
    expect(latLonToUTM(85, 0)).toBeNull();
    expect(latLonToUTM(-81, 0)).toBeNull();
    expect(latLonToUTM(Number.NaN, 0)).toBeNull();
    expect(formatUTM(85, 0)).toBe('Unavailable');
    expect(formatUTM(-81, 0)).toBe('Unavailable');
  });
});

describe('latLonToUSNG and formatUSNG', () => {
  it('converts Washington Monument with truncation (not rounding)', () => {
    expect(formatUSNG(38.889484, -77.035279)).toBe('18S UJ 23479 06481');
  });

  it('converts Malibu, CA', () => {
    expect(formatUSNG(34.025922, -118.779757)).toBe('11S LT 35683 66458');
  });

  it('converts Golden Gate Bridge, San Francisco', () => {
    expect(formatUSNG(37.819929, -122.478255)).toBe('10S EG 45919 85964');
  });

  it('converts Honolulu, HI', () => {
    expect(formatUSNG(21.306944, -157.858333)).toBe('4Q FJ 18413 56547');
  });

  it('converts Sydney Opera House (Southern Hemisphere)', () => {
    expect(formatUSNG(-33.856784, 151.215297)).toBe('56H LH 34900 52290');
  });

  it('converts Norway and Svalbard special zones', () => {
    expect(formatUSNG(60.3913, 5.3221)).toBe('32V KN 97353 00648');
    expect(formatUSNG(78.2232, 15.6267)).toBe('33X WG 14278 83355');
  });

  it('handles equator and just south of equator correctly', () => {
    expect(formatUSNG(0, 0)).toBe('31N AA 66021 00000');

    const southOfEquator = latLonToUSNG(-0.000001, 0);
    expect(southOfEquator?.zoneBand).toBe('M');
    expect(southOfEquator?.gridSquare).toBe('AV');
  });

  it('returns null / Unavailable outside UTM/USNG bounds', () => {
    expect(latLonToUSNG(84.5, 0)).toBeNull();
    expect(latLonToUSNG(-80.5, 0)).toBeNull();
    expect(formatUSNG(84.5, 0)).toBe('Unavailable');
  });
});
