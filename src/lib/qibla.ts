import { magvar } from 'magvar';

const KAABA = { latitude: 21.422487, longitude: 39.826206 };

function toRadians(value: number) {
  return value * Math.PI / 180;
}

export function normalizeBearing(value: number) {
  return (value % 360 + 360) % 360;
}

export function compassHeadingFromAlpha(alpha: number, screenAngle = 0) {
  if (![alpha, screenAngle].every(Number.isFinite)) return null;
  return normalizeBearing(360 - alpha + screenAngle);
}

export function shortestAngleDelta(from: number, to: number) {
  return normalizeBearing(to - from + 180) - 180;
}

export function qiblaTurn(bearing: number, heading: number) {
  const clockwise = normalizeBearing(bearing - heading);
  if (clockwise === 0) return { direction: 'aligned' as const, degrees: 0 };
  if (clockwise <= 180) return { direction: 'right' as const, degrees: clockwise };
  return { direction: 'left' as const, degrees: 360 - clockwise };
}

export function qiblaBearing(latitude: number, longitude: number) {
  const lat1 = toRadians(latitude);
  const lat2 = toRadians(KAABA.latitude);
  const delta = toRadians(KAABA.longitude - longitude);
  const y = Math.sin(delta) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(delta);
  return normalizeBearing(Math.atan2(y, x) * 180 / Math.PI);
}

export function magneticHeadingToTrue(
  magneticHeading: number,
  latitude: number,
  longitude: number,
  date = new Date(),
) {
  if (![magneticHeading, latitude, longitude].every(Number.isFinite)) return null;
  const declination = magvar(latitude, longitude, 0, date);
  return Number.isFinite(declination) ? normalizeBearing(magneticHeading + declination) : null;
}
