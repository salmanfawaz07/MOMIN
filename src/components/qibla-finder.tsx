'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Compass, MapPin, RotateCw } from 'lucide-react';
import { useApp } from '@/components/data';
import { Button } from '@/components/ui';
import { compassHeadingFromAlpha, magneticHeadingToTrue, qiblaBearing, qiblaTurn, shortestAngleDelta } from '@/lib/qibla';

type SensorStatus = 'idle' | 'listening' | 'available' | 'relative' | 'denied' | 'unsupported';
type Coordinates = { latitude: number; longitude: number };
type CompassEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};
type OrientationConstructor = typeof DeviceOrientationEvent & {
  requestPermission?: (absolute?: boolean) => Promise<'granted' | 'denied'>;
};

const TICKS = Array.from({ length: 360 }, (_, degrees) => {
  const radians = degrees * Math.PI / 180;
  const length = degrees % 30 === 0 ? 20 : degrees % 10 === 0 ? 14 : degrees % 5 === 0 ? 9 : 4;
  const radius = 158;
  return {
    degrees,
    major: degrees % 30 === 0,
    medium: degrees % 10 === 0,
    x1: 180 + Math.sin(radians) * radius,
    y1: 180 - Math.cos(radians) * radius,
    x2: 180 + Math.sin(radians) * (radius - length),
    y2: 180 - Math.cos(radians) * (radius - length),
  };
});

const DEGREE_LABELS = Array.from({ length: 36 }, (_, index) => index * 10);

function CompassDial({ bearing, dialRotation }: { bearing: number; dialRotation: number }) {
  return (
    <div
      className="relative mx-auto aspect-square w-full max-w-[430px] rounded-full border-[9px] border-[#d6c7a6] p-1 shadow-[0_24px_70px_rgba(0,0,0,.52),inset_0_0_0_1px_rgba(255,255,255,.6)]"
      style={{ background: 'radial-gradient(circle at 48% 42%, #fffdf3 0%, #f0e7d2 62%, #d2c19e 100%)' }}
      aria-label="Live Qibla compass"
    >
      <div className="absolute inset-1 rounded-full border border-[#796b50]/45" />
      <svg
        viewBox="0 0 360 360"
        className="absolute inset-0 h-full w-full transition-transform duration-100 ease-out"
        style={{ transform: `rotate(${dialRotation}deg)` }}
        aria-hidden="true"
      >
        <circle cx="180" cy="180" r="169" fill="none" stroke="#847658" strokeOpacity=".7" strokeWidth="1" />
        <circle cx="180" cy="180" r="151" fill="none" stroke="#9c8a68" strokeOpacity=".65" strokeWidth="1" />
        {TICKS.map((tick) => (
          <line
            key={tick.degrees}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={tick.major ? '#3d3020' : '#75674d'}
            strokeOpacity={tick.major ? '.9' : tick.medium ? '.75' : '.52'}
            strokeWidth={tick.major ? 1.5 : tick.medium ? 1 : .65}
          />
        ))}
        {DEGREE_LABELS.map((degrees) => {
          const radians = degrees * Math.PI / 180;
          return (
            <text
              key={degrees}
              x={180 + Math.sin(radians) * 132}
              y={180 - Math.cos(radians) * 132}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#493b28"
              fontFamily="Georgia, serif"
              fontSize="8"
            >
              {degrees}
            </text>
          );
        })}
        <circle cx="180" cy="180" r="93" fill="none" stroke="#9c8a68" strokeOpacity=".35" strokeWidth="1" />
        <g transform={`rotate(${bearing} 180 180)`}>
          <path d="M180 15 L190 39 L180 34 L170 39 Z" fill="#755628" stroke="#3b2b18" strokeWidth="1.5" />
          <circle cx="180" cy="17" r="3" fill="#f3d996" />
          <text x="180" y="52" textAnchor="middle" fill="#5a4528" fontFamily="Arial, sans-serif" fontSize="7" fontWeight="700" letterSpacing="1.4">
            QIBLA
          </text>
        </g>
        <circle cx="180" cy="180" r="4" fill="#493b28" />
      </svg>
      <svg viewBox="0 0 360 360" className="pointer-events-none absolute inset-0 z-10 h-full w-full" aria-hidden="true">
        <path d="M180 106 L199 211 L180 199 L161 211 Z" fill="#fffdf3" stroke="#665333" strokeWidth="2" />
        <path d="M180 123 L188 190 L180 185 L172 190 Z" fill="#8d6a32" />
        <circle cx="180" cy="180" r="7" fill="#fffdf3" stroke="#665333" strokeWidth="2" />
        <path d="M180 8 L193 31 L167 31 Z" fill="#352619" stroke="#d8c99e" strokeWidth="2" />
      </svg>
    </div>
  );
}

export function QiblaFinder() {
  const { prayerPreferences, prayerPreferencesLoading } = useApp();
  const [heading, setHeading] = useState<number | null>(null);
  const [dialRotation, setDialRotation] = useState(0);
  const [sensorStatus, setSensorStatus] = useState<SensorStatus>('idle');
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const listener = useRef<((event: Event) => void) | null>(null);
  const sensorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousHeading = useRef<number | null>(null);
  const coordinatesRef = useRef<Coordinates | null>(null);

  const coordinates = useMemo<Coordinates | null>(() => {
    const latitude = Number(prayerPreferences?.latitude);
    const longitude = Number(prayerPreferences?.longitude);
    if (prayerPreferences?.latitude == null || prayerPreferences.longitude == null
      || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return { latitude, longitude };
  }, [prayerPreferences]);
  coordinatesRef.current = coordinates;

  const bearing = useMemo(
    () => coordinates ? qiblaBearing(coordinates.latitude, coordinates.longitude) : null,
    [coordinates],
  );

  const stopCompass = () => {
    if (listener.current) {
      window.removeEventListener('deviceorientation', listener.current);
      window.removeEventListener('deviceorientationabsolute', listener.current);
      listener.current = null;
    }
    if (sensorTimeout.current) {
      clearTimeout(sensorTimeout.current);
      sensorTimeout.current = null;
    }
    previousHeading.current = null;
    setHeading(null);
    setDialRotation(0);
    setAccuracy(null);
    setSensorStatus('idle');
  };

  useEffect(() => () => {
    if (listener.current) {
      window.removeEventListener('deviceorientation', listener.current);
      window.removeEventListener('deviceorientationabsolute', listener.current);
    }
    if (sensorTimeout.current) clearTimeout(sensorTimeout.current);
  }, []);

  const startCompass = async () => {
    const Orientation = window.DeviceOrientationEvent as OrientationConstructor | undefined;
    if (!Orientation) {
      setSensorStatus('unsupported');
      return;
    }
    try {
      if (typeof Orientation.requestPermission === 'function') {
        const permission = await Orientation.requestPermission(true);
        if (permission !== 'granted') {
          setSensorStatus('denied');
          return;
        }
      }
    } catch (error) {
      console.error('[qibla] Device orientation permission failed', error);
      setSensorStatus('denied');
      return;
    }

    if (listener.current) {
      window.removeEventListener('deviceorientation', listener.current);
      window.removeEventListener('deviceorientationabsolute', listener.current);
    }
    if (sensorTimeout.current) clearTimeout(sensorTimeout.current);
    previousHeading.current = null;
    setHeading(null);
    setDialRotation(0);
    setSensorStatus('listening');

    const handleOrientation = (rawEvent: Event) => {
      const event = rawEvent as CompassEvent;
      const location = coordinatesRef.current;
      let nextHeading: number | null = null;
      if (typeof event.webkitCompassHeading === 'number' && Number.isFinite(event.webkitCompassHeading)) {
        nextHeading = location
          ? magneticHeadingToTrue(event.webkitCompassHeading, location.latitude, location.longitude)
          : null;
        if (typeof event.webkitCompassAccuracy === 'number' && Number.isFinite(event.webkitCompassAccuracy)) {
          setAccuracy(event.webkitCompassAccuracy);
        }
      } else if (event.alpha != null && Number.isFinite(event.alpha) && (event.absolute || event.type === 'deviceorientationabsolute')) {
        nextHeading = compassHeadingFromAlpha(event.alpha, window.screen.orientation?.angle ?? 0);
      }

      if (nextHeading == null) {
        setSensorStatus((current) => current === 'available' ? current : 'relative');
        return;
      }

      const normalized = ((nextHeading % 360) + 360) % 360;
      const previous = previousHeading.current;
      previousHeading.current = normalized;
      setHeading(normalized);
      setDialRotation((current) => previous == null ? -normalized : current - shortestAngleDelta(previous, normalized));
      setSensorStatus('available');
    };

    listener.current = handleOrientation;
    window.addEventListener('deviceorientation', handleOrientation);
    window.addEventListener('deviceorientationabsolute', handleOrientation);
    sensorTimeout.current = setTimeout(() => {
      setSensorStatus((current) => current === 'listening' ? 'unsupported' : current);
    }, 5000);
  };

  const turn = bearing != null && heading != null ? qiblaTurn(bearing, heading) : null;
  const isAligned = turn?.direction === 'aligned' || (turn != null && turn.degrees <= 2);
  const directionText = !turn
    ? 'Compass inactive'
    : isAligned
      ? 'You are facing the Qibla'
      : `Turn ${turn.direction} ${Math.round(turn.degrees)}°`;
  const locationName = prayerPreferences?.location_name || 'Saved prayer location';

  return (
    <div className="animate-rise space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/home" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
            <ArrowLeft className="h-4 w-4" aria-hidden />Back to home
          </Link>
          <p className="eyebrow">Direction to the Kaaba</p>
          <h1 className="serif mt-1 text-4xl sm:text-5xl">Qibla Finder</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">Hold your phone flat and turn until the Qibla marker meets the pointer.</p>
        </div>
        {bearing != null && (
          <Link href="/settings/prayer" className="inline-flex items-center gap-2 rounded-full border border-line/15 px-3 py-2 text-sm text-muted hover:text-fg">
            <MapPin className="h-4 w-4 text-accent-strong" aria-hidden />
            {locationName}
          </Link>
        )}
      </header>

      {prayerPreferencesLoading ? (
        <section className="card p-6 text-sm text-muted" role="status">Loading your saved prayer location…</section>
      ) : bearing == null ? (
        <section className="card space-y-4 p-6">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-strong/10 text-accent-strong"><MapPin aria-hidden /></div>
          <div><h2 className="serif text-2xl">Set your location first</h2><p className="mt-1 text-sm text-muted">The Qibla bearing is calculated from your saved prayer location.</p></div>
          <Link href="/settings/prayer" className="inline-flex text-sm font-medium text-accent-strong underline underline-offset-4">Open prayer and location settings</Link>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.85fr)]">
          <section className="card overflow-hidden p-4 sm:p-7">
            <div className="rounded-2xl p-4 sm:p-7" style={{ background: 'radial-gradient(ellipse at 50% 35%, #4b321d 0%, #29190e 57%, #1b120d 100%)' }}>
              <CompassDial bearing={bearing} dialRotation={dialRotation} />
              <div className="mx-auto mt-5 flex max-w-[430px] items-center justify-between gap-3 text-xs text-[#e9dcc0]">
                <span className="inline-flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${sensorStatus === 'available' ? 'bg-emerald-400' : 'bg-[#c6aa76]'}`} />
                  {sensorStatus === 'available' ? 'Live compass' : 'Calculated direction'}
                </span>
                <span className="tabular-nums">{Math.round(bearing)}° true north</span>
              </div>
            </div>
          </section>

          <aside className="space-y-4">
            <section className="card space-y-5 p-5 sm:p-6">
              <div>
                <p className="eyebrow">Your direction</p>
                <p className="serif mt-2 text-5xl tabular-nums">{Math.round(bearing)}°</p>
                <p className="mt-1 text-sm text-muted">Qibla bearing from {locationName}</p>
              </div>
              <div className="rounded-xl border border-line/10 bg-elevated/50 p-4">
                <p className="text-sm font-medium">{sensorStatus === 'available' ? directionText : 'Start the live compass'}</p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {sensorStatus === 'available' && heading != null
                    ? `Device heading ${Math.round(heading)}°${accuracy != null ? ` · sensor accuracy ±${Math.round(accuracy)}°` : ''}`
                    : 'Allow motion and orientation access, then rotate your phone to follow the live compass.'}
                </p>
              </div>
              {sensorStatus === 'relative' && <p role="status" className="text-xs leading-5 text-amber-strong">This browser only provided relative motion, not a compass heading. Try a supported mobile browser and hold the phone flat.</p>}
              {sensorStatus === 'denied' && <p role="status" className="text-xs leading-5 text-amber-strong">Compass permission was denied. Allow motion access in your browser settings, then try again.</p>}
              {sensorStatus === 'unsupported' && <p role="status" className="text-xs leading-5 text-amber-strong">A live compass is not available on this device. The calculated Qibla bearing is still shown.</p>}
              {sensorStatus === 'available'
                ? <Button variant="ghost" onClick={stopCompass}><RotateCw className="h-4 w-4" aria-hidden />Stop compass</Button>
                : <Button variant="primary" onClick={() => void startCompass()} disabled={sensorStatus === 'listening'}>
                  <Compass className="h-4 w-4" aria-hidden />{sensorStatus === 'listening' ? 'Waiting for compass…' : 'Start live compass'}
                </Button>}
            </section>
            <p className="px-1 text-xs leading-5 text-muted">For a steadier reading, keep your phone flat and away from magnets, metal cases, and electronics. Compass sensors can be affected by nearby interference.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
