'use client';

import { useEffect, useMemo, useState } from 'react';
import { registerDeenMediaAsset, removeDeenMediaAsset } from '@/app/admin/actions';
import { Button, EmptyState, Field, Input, Select, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Role = 'super_admin' | 'content_admin' | 'reviewer';
type Target = { id: string; title: string; kind: 'dhikr' | 'dua' | 'sunnah' };
type Media = {
  id: string;
  entry_id: string | null;
  sunnah_entry_id: string | null;
  media_type: 'image' | 'audio';
  storage_bucket: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  created_at: string;
};
const MIME_EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/ogg': 'ogg',
};

export default function MediaLibraryPage() {
  const toast = useToast();
  const [role, setRole] = useState<Role | null>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [media, setMedia] = useState<Media[]>([]);
  const [selectedTarget, setSelectedTarget] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'audio'>('image');
  const [reciter, setReciter] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const sb = createClient();
    const [roleResult, entriesResult, translationsResult, sunnahResult, mediaResult] = await Promise.all([
      sb.rpc('current_admin_role'),
      sb.from('deen_entries').select('id,content_type,slug').is('deleted_at', null).order('created_at', { ascending: false }),
      sb.from('deen_entry_translations').select('entry_id,title').eq('locale', 'en'),
      sb.from('sunnah_entries').select('id,title').is('deleted_at', null).order('updated_at', { ascending: false }),
      sb.from('deen_media_assets').select('id,entry_id,sunnah_entry_id,media_type,storage_bucket,storage_path,original_filename,mime_type,file_size_bytes,created_at').order('created_at', { ascending: false }),
    ]);
    const error = roleResult.error || entriesResult.error || translationsResult.error || sunnahResult.error || mediaResult.error;
    if (error) {
      console.error('[media-library-load]', error);
      toast('error', 'Could not load the media library.');
      return;
    }
    if (roleResult.data === 'super_admin' || roleResult.data === 'content_admin' || roleResult.data === 'reviewer') setRole(roleResult.data);
    const titles = new Map((translationsResult.data ?? []).map((row) => [row.entry_id, row.title]));
    setTargets([
      ...(entriesResult.data ?? []).map((row) => ({
        id: row.id,
        title: titles.get(row.id) ?? row.slug,
        kind: row.content_type as 'dhikr' | 'dua',
      })),
      ...(sunnahResult.data ?? []).map((row) => ({ id: row.id, title: row.title, kind: 'sunnah' as const })),
    ]);
    setMedia((mediaResult.data ?? []) as Media[]);
  };
  useEffect(() => { void load(); }, []);

  const targetMap = useMemo(() => new Map(targets.map((target) => [target.id, target])), [targets]);

  const upload = async () => {
    if (!file) {
      toast('error', 'Choose a file first.');
      return;
    }
    const target = targets.find((item) => item.id === selectedTarget);
    if (!target) {
      toast('error', 'Choose a Deen or Sunnah entry.');
      return;
    }
    if (target.kind === 'sunnah' && mediaType === 'audio') {
      toast('error', 'Audio recitations can currently be linked to Dhikr and Dua entries only.');
      return;
    }
    const extension = MIME_EXTENSION[file.type];
    if (!extension || file.size < 1 || file.size > 25 * 1024 * 1024 || (mediaType === 'image') !== file.type.startsWith('image/')) {
      toast('error', 'Choose a supported image or audio file under 25 MB.');
      return;
    }
    setBusy(true);
    const sb = createClient();
    const { data: { user }, error: userError } = await sb.auth.getUser();
    if (userError || !user) {
      setBusy(false);
      toast('error', 'Your admin session has expired.');
      return;
    }
    const storagePath = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await sb.storage.from('deen-media').upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadError) {
      setBusy(false);
      console.error('[media-upload]', uploadError);
      toast('error', 'Could not upload this file.');
      return;
    }
    const result = await registerDeenMediaAsset({
      entry_id: target.kind === 'sunnah' ? null : target.id,
      sunnah_entry_id: target.kind === 'sunnah' ? target.id : null,
      media_type: mediaType,
      storage_path: storagePath,
      original_filename: file.name,
      mime_type: file.type,
      file_size_bytes: file.size,
      reciter,
      duration_seconds: null,
    });
    setBusy(false);
    if (!result.ok) {
      const { error: cleanupError } = await sb.storage.from('deen-media').remove([storagePath]);
      if (cleanupError) {
        console.error('[media-upload-cleanup]', cleanupError);
        toast('error', `${result.error} The uploaded file could not be removed automatically.`);
      } else {
        toast('error', result.error);
      }
      return;
    }
    toast('ok', 'Media uploaded and linked.');
    setFile(null);
    setReciter('');
    await load();
  };

  const remove = async (item: Media) => {
    if (!window.confirm(`Permanently remove ${item.original_filename}?`)) return;
    setBusy(true);
    const result = await removeDeenMediaAsset(item.id);
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', 'Media removed.');
    await load();
  };

  return (
    <div className="animate-rise space-y-6">
      <header><p className="eyebrow">Private storage · 25 MB per file</p><h1 className="serif mt-1 text-4xl">Media library</h1><p className="mt-2 max-w-2xl text-sm text-muted">Files stay in a private bucket. Public reading pages receive short-lived signed URLs only for published content.</p></header>
      {role !== 'reviewer' && (
        <section className="card space-y-4 p-5">
          <h2 className="serif text-2xl">Upload media</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Entry">{(id) => <Select id={id} value={selectedTarget} onChange={(event) => setSelectedTarget(event.target.value)}><option value="">Select an entry</option>{targets.map((target) => <option key={`${target.kind}-${target.id}`} value={target.id}>{target.kind.toUpperCase()} · {target.title}</option>)}</Select>}</Field>
            <Field label="Media type">{(id) => <Select id={id} value={mediaType} onChange={(event) => { setMediaType(event.target.value as 'image' | 'audio'); setFile(null); }}><option value="image">Featured image</option><option value="audio">Audio recitation</option></Select>}</Field>
            {mediaType === 'audio' && <Field label="Reciter (optional)">{(id) => <Input id={id} maxLength={200} value={reciter} onChange={(event) => setReciter(event.target.value)} />}</Field>}
            <Field label="File">{(id) => <Input id={id} type="file" accept={mediaType === 'image' ? 'image/jpeg,image/png,image/webp' : 'audio/mpeg,audio/mp4,audio/wav,audio/ogg'} onChange={(event) => setFile(event.target.files?.[0] ?? null)} />}</Field>
          </div>
          <Button variant="primary" loading={busy} disabled={!file || !selectedTarget} onClick={() => void upload()}>Upload and link</Button>
          <p className="text-xs text-muted">Supported formats: JPEG, PNG, WebP, MP3, MP4/M4A, WAV and OGG. Images attached to Sunnah entries are kept in the media library; Dhikr and Dua images are linked as featured artwork.</p>
        </section>
      )}
      {media.length === 0 ? <EmptyState title="No media uploaded" /> : (
        <ul className="space-y-3">
          {media.map((item) => {
            const target = item.entry_id ? targetMap.get(item.entry_id) : item.sunnah_entry_id ? targetMap.get(item.sunnah_entry_id) : undefined;
            return (
              <li key={item.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><p className="eyebrow">{item.media_type} · {item.mime_type} · {(item.file_size_bytes / (1024 * 1024)).toFixed(1)} MB</p><h2 className="truncate font-medium">{item.original_filename}</h2><p className="mt-1 truncate text-xs text-muted">{target ? `${target.kind} · ${target.title}` : item.storage_path}</p></div>
                {role !== 'reviewer' && <Button size="sm" variant="danger" loading={busy} onClick={() => void remove(item)}>Remove</Button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
