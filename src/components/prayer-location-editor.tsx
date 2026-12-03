'use client';
import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { LocateFixed, MapPin } from 'lucide-react';
import { savePrayerPreferences } from '@/app/actions';
import { todayIn } from '@/lib/dates.ts';
import { createClient } from '@/lib/supabase/client';
import { fetchPrayerTimes } from '@/lib/prayer-times';
import type { PrayerPreferences } from '@/lib/types';
import { Button, Field, Input, Select, Switch, useToast } from './ui';

type Place = { display_name: string; lat: string; lon: string; address?: Record<string, string> };
type Choice = { latitude: number; longitude: number; location_name: string; timezone: string };
const METHODS: PrayerPreferences['calculation_method'][] = ['MWL', 'ISNA', 'Egypt', 'Makkah', 'Karachi', 'Tehran', 'Jafari'];

type AppSettingsPlugin = {
  getLocationPermissionState(): Promise<{ state: 'granted' | 'prompt' | 'denied' }>;
  openLocationSettings(): Promise<void>;
};
const AppSettings = registerPlugin<AppSettingsPlugin>('AppSettings');

function deviceTimezone() {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timezone) throw new Error('Your device timezone could not be detected.');
  return timezone;
}

function placeName(place: Place) {
  const address = place.address ?? {};
  const city = address.city || address.town || address.village || address.municipality || address.county;
  const name = [city, address.country].filter(Boolean).join(', ') || place.display_name;
  return name.slice(0, 120);
}

async function reverseGeocode(latitude: number, longitude: number) {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Your coordinates were found, but the place name could not be looked up. Try a manual place search.');
  const result = await response.json();
  const address = result?.address ?? {};
  const city = address.city || address.town || address.village || address.municipality || address.county;
  const country = address.country;
  if (!city && !country) throw new Error('A place name could not be found for your coordinates. Try a manual place search.');
  return [city, country].filter(Boolean).join(', ').slice(0, 120);
}

function browserCoordinates() {
  return new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });
}

async function currentCoordinates() {
  if (!Capacitor.isNativePlatform()) {
    if (!navigator.geolocation) throw new Error('Device location is not available in this browser.');
    return browserCoordinates();
  }

  let permission = await Geolocation.checkPermissions();
  if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
    permission = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
  }
  if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
    throw new Error('Location permission was denied. Allow location access in Android settings, or search for a place manually.');
  }

  const { coords } = await Geolocation.getCurrentPosition({
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  });
  return { latitude: coords.latitude, longitude: coords.longitude };
}

function locationErrorMessage(cause: unknown) {
  const error = cause as { code?: number; message?: string };
  const message = typeof error?.message === 'string' ? error.message : '';
  if (error?.code === 1 || /permission.*denied|denied.*permission|user denied/i.test(message)) {
    return 'Location permission was denied. Allow location access in your device settings, or search for a place manually.';
  }
  if (error?.code === 2 || /location.*unavailable|location.*not available|location services.*disabled/i.test(message)) {
    return 'Your device could not determine a location. Check location services or search for a place manually.';
  }
  if (error?.code === 3 || /timeout|timed\s*out/i.test(message)) {
    return 'The location request timed out. Try again or search for a place manually.';
  }
  return message || 'The device location could not be retrieved. Search for a place manually.';
}

export function PrayerLocationEditor({ onSaved }: { onSaved: (choice: Choice) => void }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [method, setMethod] = useState<PrayerPreferences['calculation_method']>('MWL');
  const [asr, setAsr] = useState<PrayerPreferences['asr_method']>('standard');
  const [existing, setExisting] = useState<PrayerPreferences | null>(null);
  const [prayerNotifications, setPrayerNotifications] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locationState, setLocationState] = useState<'unknown'|'prompt'|'granted'|'denied'|'permanentlyDenied'|'unavailable'>('unknown');
  const [browserPermission, setBrowserPermission] = useState<PermissionState>('prompt');

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      void AppSettings.getLocationPermissionState().then(({ state }) => setLocationState(state === 'prompt' ? 'prompt' : state === 'granted' ? 'granted' : 'denied'));
      return;
    }
    if (!navigator.permissions?.query) return;
    void navigator.permissions.query({ name: 'geolocation' as PermissionName }).then((status) => {
      setBrowserPermission(status.state);
      status.onchange = () => setBrowserPermission(status.state);
    }).catch(() => setBrowserPermission('prompt'));
  }, []);

  useEffect(() => {
    createClient().from('prayer_preferences').select('*').maybeSingle().then(({ data, error: loadError }) => {
      if (loadError) {
        setError('Saved prayer preferences could not be loaded.');
        return;
      }
      if (!data) return;
      setExisting(data as PrayerPreferences);
      setPrayerNotifications(Boolean(data.prayer_notifications));
      if (data.calculation_method && METHODS.includes(data.calculation_method)) setMethod(data.calculation_method);
      if (data.asr_method === 'hanafi' || data.asr_method === 'standard') setAsr(data.asr_method);
    });
  }, []);

  const save = async (choice: Choice, notifications = prayerNotifications) => {
    const r = await savePrayerPreferences({
      ...choice,
      calculation_method: method,
      asr_method: asr,
      prayer_notifications: notifications,
    });
    if (!r.ok) {
      toast('error', r.error);
      return false;
    }
    setExisting({
      ...choice,
      calculation_method: method,
      asr_method: asr,
      prayer_notifications: notifications,
    });
    window.dispatchEvent(new Event('momin:prayer-preferences-updated'));
    onSaved(choice);
    return true;
  };

  const updateSettings = async () => {
    if (existing?.latitude == null || existing.longitude == null) {
      toast('error', 'Choose a location first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await save({
        latitude: Number(existing.latitude),
        longitude: Number(existing.longitude),
        location_name: existing.location_name || 'Saved location',
        timezone: existing.timezone || deviceTimezone(),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Prayer settings could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    if (query.trim().length < 2) {
      setError('Enter a city, town, or place name.');
      return;
    }
    setBusy(true);
    setError(null);
    setPlaces([]);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query.trim())}`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Place search is currently unavailable.');
      const result = await response.json() as Place[];
      setPlaces(result);
      if (result.length === 0) setError('No matching places found. Try a nearby city or a more specific name.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not search for that place.');
    } finally {
      setBusy(false);
    }
  };

  const saveManualPlace = async (place: Place) => {
    setBusy(true);
    setError(null);
    try {
      const latitude = Number(place.lat), longitude = Number(place.lon);
      const timezone = deviceTimezone();
      const result = await fetchPrayerTimes(latitude, longitude, timezone, method, asr);
      if (!result.timezoneDetected) throw new Error('The place was found, but its timezone could not be determined. Try another location.');
      const actualTimezone = result.timezone;
      new Intl.DateTimeFormat('en', { timeZone: actualTimezone });
      const saved = await save({ latitude, longitude, location_name: placeName(place), timezone: actualTimezone });
      if (saved) setPlaces([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The place timezone could not be determined. Try another location.');
    } finally {
      setBusy(false);
    }
  };

  const current = async () => {
    setBusy(true);
    setError(null);
    try {
      if (Capacitor.isNativePlatform()) {
        const before = await AppSettings.getLocationPermissionState();
        if (before.state === 'denied') {
          setLocationState('denied');
          throw new Error('Location permission was denied. Android location access is not currently enabled, or search for a place manually.');
        }
        let permission = await Geolocation.checkPermissions();
        if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
          if (before.state !== 'prompt') {
            throw new Error('Location permission is not available. Open Android App Settings or search for a place manually.');
          }
          permission = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
        }
        if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
          const after = await AppSettings.getLocationPermissionState();
          setLocationState(after.state === 'denied' ? 'denied' : 'permanentlyDenied');
          throw new Error('Location permission was denied. Open Android App Settings to enable location, or search for a place manually.');
        }
        setLocationState('granted');
      } else {
        if (browserPermission === 'denied') {
          throw new Error('Location permission was denied. Enable location for this site in your browser’s site settings, or search for a place manually.');
        }
      }
      const { latitude, longitude } = await currentCoordinates();
      const deviceZone = deviceTimezone();
      const [location_name, firstCalculation] = await Promise.all([
        reverseGeocode(latitude, longitude),
        fetchPrayerTimes(latitude, longitude, deviceZone, method, asr),
      ]);
      if (!firstCalculation.timezoneDetected) {
        throw new Error('Your coordinates were found, but their timezone could not be determined. Search for a place manually.');
      }
      const timezone = firstCalculation.timezone;
      const deviceDate = todayIn(deviceZone);
      const locationDate = todayIn(timezone);
      if (locationDate !== deviceDate) {
        await fetchPrayerTimes(latitude, longitude, timezone, method, asr, locationDate);
      }
      const saved = await save({ latitude, longitude, location_name, timezone });
      if (saved) setPlaces([]);
    } catch (cause) {
      setError(locationErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  const togglePrayerNotifications = async (enabled: boolean) => {
    setPrayerNotifications(enabled);
    if (existing?.latitude == null || existing.longitude == null) return;
    setBusy(true);
    try {
      const saved = await save({
        latitude: Number(existing.latitude),
        longitude: Number(existing.longitude),
        location_name: existing.location_name || 'Saved location',
        timezone: existing.timezone || deviceTimezone(),
      }, enabled);
      if (!saved) setPrayerNotifications(!enabled);
    } catch (cause) {
      setPrayerNotifications(!enabled);
      setError(cause instanceof Error ? cause.message : 'Prayer reminder preference could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Calculation method">{id => <Select id={id} value={method} onChange={e => setMethod(e.target.value as PrayerPreferences['calculation_method'])}>{METHODS.map(m => <option key={m} value={m}>{m === 'MWL' ? 'Muslim World League' : m === 'ISNA' ? 'ISNA' : m === 'Egypt' ? 'Egyptian General Authority' : m === 'Makkah' ? 'Umm al-Qura (Makkah)' : m === 'Karachi' ? 'University of Islamic Sciences, Karachi' : m === 'Tehran' ? 'Institute of Geophysics, Tehran' : 'Shia Ithna-Ashari (Jafari)'}</option>)}</Select>}</Field>
      <Field label="Asr calculation">{id => <Select id={id} value={asr} onChange={e => setAsr(e.target.value as PrayerPreferences['asr_method'])}><option value="standard">Standard</option><option value="hanafi">Hanafi</option></Select>}</Field>
    </div>
    {existing?.location_name && <p className="text-xs text-muted">Saved place: {existing.location_name} · {existing.timezone || 'Timezone not recorded'}</p>}
    {existing?.latitude != null && <div className="flex flex-wrap items-center gap-3">
      <Button onClick={updateSettings} loading={busy}>Save prayer settings</Button>
      <div className="flex items-center gap-2 text-sm"><Switch label="Prayer reminders" checked={prayerNotifications} disabled={busy} onChange={togglePrayerNotifications} /><span>Prayer reminders</span></div>
    </div>}
    <div className="flex flex-wrap gap-2">
      <Button onClick={current} loading={busy}><LocateFixed className="h-4 w-4" />Use current location</Button>
      <span className="self-center text-xs text-muted">Or search for a place manually</span>
    </div>
    {Capacitor.isNativePlatform() && locationState === 'permanentlyDenied' && <div className="rounded-md border border-danger/20 bg-danger/5 p-3 text-sm">
      <p className="text-danger">Location permission is permanently denied.</p>
      <Button className="mt-2" size="sm" onClick={() => AppSettings.openLocationSettings().catch(() => setError('Android App Settings could not be opened.'))}>Open Android App Settings</Button>
    </div>}
    {!Capacitor.isNativePlatform() && browserPermission === 'denied' && <div className="rounded-md border border-danger/20 bg-danger/5 p-3 text-sm text-danger">
      Location permission is denied. Open this site&apos;s browser settings and allow Location, or use manual search below.
    </div>}
    <div className="flex gap-2">
      <Input aria-label="City or place name" placeholder="City, town, or place" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(); } }} />
      <Button onClick={search} loading={busy}><MapPin className="h-4 w-4" />Search</Button>
    </div>
    {busy && <p role="status" className="text-sm text-muted">Finding your location and local prayer settings…</p>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {places.length > 0 && <ul className="space-y-1" aria-label="Place search results">{places.map(place => <li key={`${place.lat}:${place.lon}`}>
      <button disabled={busy} onClick={() => saveManualPlace(place)} className="w-full rounded-md border border-line/10 px-3 py-2 text-left text-sm hover:bg-line/5 disabled:opacity-50">
        <span className="block">{place.display_name}</span>
      </button>
    </li>)}</ul>}
    <p className="text-xs text-muted">Place search and reverse geocoding use OpenStreetMap Nominatim. Prayer times use the Aladhan API. Your coordinates and timezone are saved with your prayer preferences.</p>
  </div>;
}
