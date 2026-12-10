'use client';
import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { savePrayerPreferences } from '@/app/actions';
import { createClient } from '@/lib/supabase/client';
import { fetchPrayerTimes } from '@/lib/prayer-times';
import type { PrayerPreferences } from '@/lib/types';
import { Button, Field, Input, Select, Switch, useToast } from './ui';

type Place = { display_name: string; lat: string; lon: string; address?: Record<string, string> };
type Choice = { latitude: number; longitude: number; location_name: string; timezone: string };
const METHODS: PrayerPreferences['calculation_method'][] = ['MWL', 'ISNA', 'Egypt', 'Makkah', 'Karachi', 'Tehran', 'Jafari'];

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
  const [notice, setNotice] = useState<string | null>(null);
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
      setError(cause instanceof TypeError
        ? 'Prayer settings could not be saved. Check your connection and try again.'
        : cause instanceof Error ? cause.message : 'Prayer settings could not be saved.');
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
    setNotice(null);
    setPlaces([]);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query.trim())}`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Place search is currently unavailable.');
      const result = await response.json() as Place[];
      setPlaces(result);
      if (result.length === 0) setError('No matching places found. Try a nearby city or a more specific name.');
    } catch (cause) {
      setError(cause instanceof TypeError
        ? 'Place search could not connect. Check your connection and try again.'
        : cause instanceof Error ? cause.message : 'Could not search for that place.');
    } finally {
      setBusy(false);
    }
  };

  const saveManualPlace = async (place: Place) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const latitude = Number(place.lat), longitude = Number(place.lon);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        throw new Error('The selected place returned invalid coordinates. Try another location.');
      }
      const fallbackTimezone = deviceTimezone();
      let actualTimezone = fallbackTimezone;
      let usedFallbackTimezone = false;
      try {
        const result = await fetchPrayerTimes(latitude, longitude, fallbackTimezone, method, asr);
        if (result.timezoneDetected) actualTimezone = result.timezone;
        else usedFallbackTimezone = true;
      } catch {
        usedFallbackTimezone = true;
      }
      new Intl.DateTimeFormat('en', { timeZone: actualTimezone });
      const saved = await save({ latitude, longitude, location_name: placeName(place), timezone: actualTimezone });
      if (saved) {
        setPlaces([]);
        if (usedFallbackTimezone) {
          setNotice("Location saved with your device timezone because the prayer-time service could not determine this place's timezone. Prayer times may differ if this place is in another timezone.");
        }
      }
    } catch (cause) {
      setError(cause instanceof TypeError
        ? 'Could not save this location. Check your connection and try again.'
        : cause instanceof Error ? cause.message : 'Could not save this location.');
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
      setError(cause instanceof TypeError
        ? 'Prayer reminder preference could not be saved. Check your connection and try again.'
        : cause instanceof Error ? cause.message : 'Prayer reminder preference could not be saved.');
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
    <div className="flex gap-2">
      <Input aria-label="City or place name" placeholder="City, town, or place" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(); } }} />
      <Button onClick={search} loading={busy}><MapPin className="h-4 w-4" />Search</Button>
    </div>
    {busy && <p role="status" className="text-sm text-muted">Searching for your place and updating prayer settings…</p>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {notice && <p role="status" className="text-sm text-muted">{notice}</p>}
    {places.length > 0 && <ul className="space-y-1" aria-label="Place search results">{places.map(place => <li key={`${place.lat}:${place.lon}`}>
      <button disabled={busy} onClick={() => saveManualPlace(place)} className="w-full rounded-md border border-line/10 px-3 py-2 text-left text-sm hover:bg-line/5 disabled:opacity-50">
        <span className="block">{place.display_name}</span>
      </button>
    </li>)}</ul>}
    <p className="text-xs text-muted">Place search uses OpenStreetMap Nominatim. Prayer times use the Aladhan API. Your selected place, coordinates, and timezone are saved with your prayer preferences.</p>
  </div>;
}
