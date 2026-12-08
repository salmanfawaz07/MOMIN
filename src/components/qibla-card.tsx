'use client';

import { Compass, MapPin } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './data';
import { Button, Field, Input } from './ui';
import { magneticHeadingToTrue, qiblaBearing } from '@/lib/qibla';

export function QiblaCard() {
  const { prayerPreferences } = useApp();
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorStatus, setSensorStatus] = useState<'idle' | 'listening' | 'available' | 'relative' | 'denied' | 'unsupported'>('idle');
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLatitude, setManualLatitude] = useState('');
  const [manualLongitude, setManualLongitude] = useState('');
  const [manualCoordinates, setManualCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const orientationListener = useRef<((event: Event) => void) | null>(null);
  const sensorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const coordinates = useMemo(() => {
    if (manualCoordinates) return manualCoordinates;
    if (prayerPreferences?.latitude == null || prayerPreferences?.longitude == null) return null;
    return { latitude: Number(prayerPreferences.latitude), longitude: Number(prayerPreferences.longitude) };
  }, [manualCoordinates, prayerPreferences]);

  const baseBearing = useMemo(() => {
    if (!coordinates) return null;
    return qiblaBearing(coordinates.latitude, coordinates.longitude);
  }, [coordinates]);

  const startListening = useCallback(() => {
    setSensorStatus('listening');
    const listener = (rawEvent: Event) => {
      const event = rawEvent as DeviceOrientationEvent & { webkitCompassHeading?: number };
      if (typeof event.webkitCompassHeading === 'number') {
        const trueHeading = coordinates
          ? magneticHeadingToTrue(event.webkitCompassHeading, coordinates.latitude, coordinates.longitude)
          : null;
        if (trueHeading != null) {
          setHeading(trueHeading);
          setSensorStatus('available');
        }
        return;
      }
      if (event.alpha == null || !Number.isFinite(event.alpha)) return;
      if (event.absolute) {
        const screenAngle = window.screen.orientation?.angle ?? 0;
        setHeading((360 - event.alpha + screenAngle + 360) % 360);
        setSensorStatus('available');
      } else {
        setSensorStatus((status) => status === 'available' ? status : 'relative');
      }
    };
    if (orientationListener.current) {
      window.removeEventListener('deviceorientation', orientationListener.current);
      window.removeEventListener('deviceorientationabsolute', orientationListener.current);
    }
    orientationListener.current = listener;
    window.addEventListener('deviceorientation', listener);
    window.addEventListener('deviceorientationabsolute', listener);
    if (sensorTimeout.current) clearTimeout(sensorTimeout.current);
    sensorTimeout.current = setTimeout(() => {
      setSensorStatus((status) => status === 'listening' ? 'unsupported' : status);
    }, 4000);
  }, [coordinates]);

  useEffect(() => {
    setHeading(null);
    setSensorStatus('idle');
    const orientation = window.DeviceOrientationEvent as (typeof window.DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> });
    if (!orientation) { setSensorStatus('unsupported'); return; }
    if (typeof orientation.requestPermission !== 'function') startListening();
    return () => {
      if (orientationListener.current) {
        window.removeEventListener('deviceorientation', orientationListener.current);
        window.removeEventListener('deviceorientationabsolute', orientationListener.current);
      }
      if (sensorTimeout.current) clearTimeout(sensorTimeout.current);
    };
  }, [startListening]);

  const enableCompass = async () => {
    try {
      const Orientation = window.DeviceOrientationEvent as (typeof window.DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> });
      if (!Orientation) { setSensorStatus('unsupported'); return; }
      if (typeof Orientation.requestPermission === 'function') {
        const permission = await Orientation.requestPermission();
        if (permission !== 'granted') { setSensorStatus('denied'); return; }
      }
      startListening();
    } catch {
      setSensorStatus('denied');
    }
  };

  const applyManual = () => {
    const latitude = Number(manualLatitude);
    const longitude = Number(manualLongitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return;
    setManualCoordinates({ latitude, longitude });
    setManualOpen(false);
  };

  const direction = baseBearing == null ? null : heading == null ? baseBearing : (baseBearing - heading + 360) % 360;

  return (
    <section aria-labelledby="qibla-heading" className="card min-w-0 p-5">
      <div className="flex items-center justify-between">
        <h2 id="qibla-heading" className="eyebrow">Qibla Direction</h2>
        <MapPin className="h-4 w-4 text-accent-strong" />
      </div>
      {baseBearing == null ? (
        <div className="mt-4"><p className="text-sm text-muted">Set a location to calculate the Qibla bearing.</p><Button size="sm" className="mt-3" onClick={() => setManualOpen(true)}>Enter location</Button></div>
      ) : (
        <div className="mt-4 flex items-center gap-5">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-accent-strong/25 bg-elevated">
            <Compass className="h-14 w-14 text-accent-strong/80" style={{ transform: `rotate(${direction ?? 0}deg)` }} />
            <span className="absolute bottom-1 text-[9px] font-semibold text-accent-strong">KAABA</span>
          </div>
          <div>
            <p className="serif text-3xl tabular-nums">{baseBearing.toFixed(0)}°</p>
            <p className="mt-1 text-xs text-muted">{sensorStatus === 'available' ? `Live Compass Available · ${heading?.toFixed(0)}° heading` : 'Calculated Direction'}</p>
          </div>
        </div>
      )}
      {sensorStatus !== 'available' && baseBearing != null && <Button size="sm" variant="ghost" className="mt-3 px-0" onClick={enableCompass} disabled={sensorStatus === 'listening'}>Enable Compass</Button>}
      {manualOpen && <div className="mt-4 grid grid-cols-2 gap-2">
        <Field label="Latitude">{(id) => <Input id={id} type="number" step="any" value={manualLatitude} onChange={(event) => setManualLatitude(event.target.value)} />}</Field>
        <Field label="Longitude">{(id) => <Input id={id} type="number" step="any" value={manualLongitude} onChange={(event) => setManualLongitude(event.target.value)} />}</Field>
        <Button size="sm" className="col-span-2" onClick={applyManual}>Calculate</Button>
      </div>}
    </section>
  );
}
