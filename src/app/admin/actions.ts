'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/types';
import { emailSchema } from '@/lib/schemas.ts';
import { rateLimit } from '@/lib/ratelimit';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const adminRoleSchema = z.enum(['super_admin', 'content_admin', 'community_moderator', 'support_admin', 'read_only_admin', 'reviewer']);
const membershipSchema = z.object({
  user_id: z.string().uuid(),
  role: adminRoleSchema,
  is_active: z.boolean(),
});
const deenCategorySchema = z.object({
  id: z.string().uuid().optional(),
  content_type: z.enum(['dhikr', 'dua']),
  slug: z.string().trim().min(1).max(100),
  display_order: z.number().int().min(0).max(10000),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(1000).default(''),
});
const mediaSchema = z.object({
  entry_id: z.string().uuid().nullable(),
  sunnah_entry_id: z.string().uuid().nullable(),
  media_type: z.enum(['image', 'audio']),
  storage_path: z.string().trim().min(1).max(500),
  original_filename: z.string().trim().min(1).max(255),
  mime_type: z.enum(['image/jpeg', 'image/png', 'image/webp', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg']),
  file_size_bytes: z.number().int().min(1).max(25 * 1024 * 1024),
  reciter: z.string().trim().max(200).default(''),
  duration_seconds: z.number().int().min(0).nullable().default(null),
}).refine((value) => Number(Boolean(value.entry_id)) + Number(Boolean(value.sunnah_entry_id)) === 1, {
  message: 'Choose exactly one Deen or Sunnah entry.',
});

async function findAuthUserByEmail(service: ReturnType<typeof createAdminClient>, email: string) {
  const { data: profiles, error: profileError } = await service.from('profiles')
    .select('id').eq('email', email).limit(2);
  if (profileError) return { user: null, error: profileError };
  if (profiles.length > 1) return { user: null, error: new Error('Multiple profiles use this email address.') };
  if (profiles[0]) return { user: { id: profiles[0].id }, error: null };

  const perPage = 1000;
  for (let page = 1; ; page += 1) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage });
    if (error) return { user: null, error };
    const user = data.users.find((candidate) => candidate.email?.trim().toLowerCase() === email);
    if (user) return { user, error: null };
    if (data.users.length < perPage) return { user: null, error: null };
  }
}

async function authorizeSuperAdmin() {
  const sb = await createClient();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError || !user) return { ok: false, error: 'Your admin session has expired.' } as const;
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return { ok: false, error: 'Administrator MFA verification is required.' } as const;
  if (!(await rateLimit(`admin-manage:${user.id}`, 20, 60_000))) return { ok: false, error: 'Too many requests. Please wait a moment.' } as const;
  const { data: allowed, error } = await sb.rpc('has_admin_permission', { p_permission: 'admins.manage' });
  if (error) {
    console.error('[admin-permissions]', error);
    return { ok: false, error: 'Could not verify administrator permissions.' } as const;
  }
  if (allowed !== true) return { ok: false, error: 'Not authorised.' } as const;
  return { ok: true, sb, user } as const;
}

type SuperAdminAuthorization = Extract<Awaited<ReturnType<typeof authorizeSuperAdmin>>, { ok: true }>;

async function addExistingAdmin(
  service: ReturnType<typeof createAdminClient>,
  auth: SuperAdminAuthorization,
  userId: string,
  role: z.infer<typeof adminRoleSchema>,
): Promise<ActionResult<{ status: 'added' }>> {
  const { data: profile, error: profileLookupError } = await service.from('profiles')
    .select('role').eq('id', userId).maybeSingle();
  if (profileLookupError) {
    console.error('[admin-invite-profile-lookup]', profileLookupError);
    return { ok: false, error: 'Could not load this account profile.' };
  }
  if (!profile) return { ok: false, error: 'This account has no profile yet. Ask the user to sign in once, then try again.' };

  const { error: profileError } = await service.from('profiles').update({ role: 'admin' }).eq('id', userId);
  if (profileError) {
    console.error('[admin-invite-profile]', profileError);
    return { ok: false, error: 'Could not prepare this account for administrator access.' };
  }
  const { error: membershipError } = await auth.sb.from('admin_memberships').upsert({
    user_id: userId,
    role,
    is_active: true,
    invited_by: auth.user.id,
  }, { onConflict: 'user_id' });
  if (membershipError) {
    console.error('[admin-invite-membership]', membershipError);
    const { error: restoreError } = await service.from('profiles').update({ role: profile.role }).eq('id', userId);
    if (restoreError) console.error('[admin-invite-profile-restore]', restoreError);
    return { ok: false, error: 'Could not grant administrator access to this account.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/administrators');
  return { ok: true, data: { status: 'added' } };
}

async function authorizeContentEditor() {
  const sb = await createClient();
  const { data: { user }, error: authError } = await sb.auth.getUser();
  if (authError || !user) return { ok: false, error: 'Your admin session has expired.' } as const;
  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== 'aal2') return { ok: false, error: 'Administrator MFA verification is required.' } as const;
  if (!(await rateLimit(`admin-content:${user.id}`, 40, 60_000))) return { ok: false, error: 'Too many requests. Please wait a moment.' } as const;
  const { data: allowed, error } = await sb.rpc('has_admin_permission', { p_permission: 'content.edit' });
  if (error) {
    console.error('[admin-content-permissions]', error);
    return { ok: false, error: 'Could not verify editorial permissions.' } as const;
  }
  if (allowed !== true) return { ok: false, error: 'Not authorised.' } as const;
  return { ok: true, sb, user } as const;
}

export async function saveDeenCategory(raw: unknown): Promise<ActionResult<null>> {
  const parsed = deenCategorySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid category.' };
  const auth = await authorizeContentEditor();
  if (!auth.ok) return { ok: false, error: auth.error };
  const value = parsed.data;
  const slug = value.slug.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
  if (!slug) return { ok: false, error: 'Enter a category name that can form a URL slug.' };

  const category = value.id
    ? await auth.sb.from('deen_categories').update({
      content_type: value.content_type,
      slug,
      display_order: value.display_order,
    }).eq('id', value.id).select('id').single()
    : await auth.sb.from('deen_categories').insert({
      content_type: value.content_type,
      slug,
      display_order: value.display_order,
    }).select('id').single();
  if (category.error || !category.data) {
    console.error('[deen-category-save]', category.error);
    return { ok: false, error: 'Could not save this category. Check for duplicate slugs.' };
  }
  const translation = await auth.sb.from('deen_category_translations').upsert({
    category_id: category.data.id,
    locale: 'en',
    name: value.name,
    description: value.description,
  }, { onConflict: 'category_id,locale' });
  if (translation.error) {
    console.error('[deen-category-translation]', translation.error);
    return { ok: false, error: 'The category was saved, but its English name could not be saved.' };
  }
  revalidatePath('/admin/categories');
  revalidatePath('/admin/dhikr');
  revalidatePath('/admin/dua');
  revalidatePath('/deen/dhikr');
  revalidatePath('/deen/dua');
  return { ok: true, data: null };
}

export async function deleteDeenCategory(id: string): Promise<ActionResult<null>> {
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: 'Invalid category.' };
  const { error } = await auth.sb.rpc('soft_delete_deen_category', { p_category_id: parsed.data });
  if (error) {
    console.error('[deen-category-delete]', error);
    return { ok: false, error: error.message.includes('Move or unpublish') ? error.message : 'Could not archive this category.' };
  }
  revalidatePath('/admin/categories');
  revalidatePath('/admin/dhikr');
  revalidatePath('/admin/dua');
  return { ok: true, data: null };
}

export async function registerDeenMediaAsset(raw: unknown): Promise<ActionResult<null>> {
  const parsed = mediaSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid media details.' };
  const auth = await authorizeContentEditor();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!parsed.data.storage_path.startsWith(`${auth.user.id}/`)) {
    return { ok: false, error: 'Media must be uploaded to your assigned admin folder.' };
  }
  if (parsed.data.media_type === 'image' && !parsed.data.mime_type.startsWith('image/')) {
    return { ok: false, error: 'Choose a supported image file.' };
  }
  if (parsed.data.media_type === 'audio' && !parsed.data.mime_type.startsWith('audio/')) {
    return { ok: false, error: 'Choose a supported audio file.' };
  }
  if (parsed.data.media_type === 'audio' && parsed.data.sunnah_entry_id) {
    return { ok: false, error: 'Audio recitations can currently be linked to Dhikr and Dua entries only.' };
  }
  if (parsed.data.entry_id) {
    const { data: canEdit, error } = await auth.sb.rpc('can_edit_deen_entry', { p_entry_id: parsed.data.entry_id });
    if (error) {
      console.error('[deen-media-entry-permission]', error);
      return { ok: false, error: 'Could not verify access to this Deen entry.' };
    }
    if (canEdit !== true) return { ok: false, error: 'You cannot add media to this Deen entry in its current state.' };
  }
  if (parsed.data.sunnah_entry_id) {
    const { data: canEdit, error } = await auth.sb.rpc('can_edit_sunnah_entry', { p_entry_id: parsed.data.sunnah_entry_id });
    if (error) {
      console.error('[sunnah-media-entry-permission]', error);
      return { ok: false, error: 'Could not verify access to this Sunnah entry.' };
    }
    if (canEdit !== true) return { ok: false, error: 'You cannot add media to this Sunnah entry in its current state.' };
  }
  const { reciter, duration_seconds, ...media } = parsed.data;
  const { error } = await auth.sb.from('deen_media_assets').insert({
    ...media,
    storage_bucket: 'deen-media',
    original_filename: parsed.data.original_filename.replace(/[\\/]/g, '_'),
  });
  if (error) {
    console.error('[deen-media-register]', error);
    return { ok: false, error: 'The upload completed, but its media record could not be saved. Remove the orphaned file and retry.' };
  }
  if (parsed.data.media_type === 'image' && parsed.data.entry_id) {
    const { error: imageError } = await auth.sb.from('deen_entries')
      .update({ featured_image_path: parsed.data.storage_path }).eq('id', parsed.data.entry_id);
    if (imageError) {
      console.error('[deen-media-image-link]', imageError);
      return { ok: false, error: 'The image is stored, but this entry could not be updated. Remove the image record or retry as an editor.' };
    }
  }
  if (parsed.data.media_type === 'image' && parsed.data.sunnah_entry_id) {
    const { error: imageError } = await auth.sb.from('sunnah_entries')
      .update({ featured_image_path: parsed.data.storage_path }).eq('id', parsed.data.sunnah_entry_id);
    if (imageError) {
      console.error('[sunnah-media-image-link]', imageError);
      return { ok: false, error: 'The image is stored, but this Sunnah entry could not be updated.' };
    }
  }
  if (parsed.data.media_type === 'audio' && parsed.data.entry_id) {
    const { error: audioError } = await auth.sb.from('deen_audio_assets').insert({
      entry_id: parsed.data.entry_id,
      locale: 'en',
      storage_bucket: 'deen-media',
      storage_path: parsed.data.storage_path,
      reciter,
      duration_seconds,
      mime_type: parsed.data.mime_type,
      file_size_bytes: parsed.data.file_size_bytes,
    });
    if (audioError) {
      console.error('[deen-audio-register]', audioError);
      return { ok: false, error: 'The file is stored, but the audio record could not be linked to this entry.' };
    }
  }
  revalidatePath('/admin/media');
  return { ok: true, data: null };
}

export async function removeDeenMediaAsset(id: string): Promise<ActionResult<null>> {
  const auth = await authorizeContentEditor();
  if (!auth.ok) return { ok: false, error: auth.error };
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: 'Invalid media record.' };
  const { data: media, error: lookupError } = await auth.sb.from('deen_media_assets')
    .select('id,entry_id,sunnah_entry_id,storage_bucket,storage_path,media_type')
    .eq('id', parsed.data).maybeSingle();
  if (lookupError || !media) {
    if (lookupError) console.error('[deen-media-lookup]', lookupError);
    return { ok: false, error: 'Could not load this media record.' };
  }
  if (media.entry_id) {
    const { data: entry, error } = await auth.sb.from('deen_entries').select('status').eq('id', media.entry_id).maybeSingle();
    if (error || !entry) {
      if (error) console.error('[deen-media-parent]', error);
      return { ok: false, error: 'Could not verify the linked Deen entry.' };
    }
    if (entry.status === 'published') {
      const { data: canPublish, error: permissionError } = await auth.sb.rpc('has_admin_permission', { p_permission: 'content.publish' });
      if (permissionError) {
        console.error('[deen-media-publish-permission]', permissionError);
        return { ok: false, error: 'Could not verify publication permissions.' };
      }
      if (canPublish !== true) return { ok: false, error: 'Only a Super Admin can remove media from a published entry.' };
    }
  }
  if (media.sunnah_entry_id) {
    const { data: entry, error } = await auth.sb.from('sunnah_entries').select('status').eq('id', media.sunnah_entry_id).maybeSingle();
    if (error || !entry) {
      if (error) console.error('[sunnah-media-parent]', error);
      return { ok: false, error: 'Could not verify the linked Sunnah entry.' };
    }
    if (entry.status === 'published') {
      const { data: canPublish, error: permissionError } = await auth.sb.rpc('has_admin_permission', { p_permission: 'content.publish' });
      if (permissionError) {
        console.error('[sunnah-media-publish-permission]', permissionError);
        return { ok: false, error: 'Could not verify publication permissions.' };
      }
      if (canPublish !== true) return { ok: false, error: 'Only a Super Admin can remove media from a published entry.' };
    }
  }
  const { error: storageError } = await auth.sb.storage.from(media.storage_bucket).remove([media.storage_path]);
  if (storageError) {
    console.error('[deen-media-storage-delete]', storageError);
    return { ok: false, error: 'Could not remove the stored file.' };
  }
  if (media.media_type === 'audio' && media.entry_id) {
    const { error } = await auth.sb.from('deen_audio_assets').delete().eq('entry_id', media.entry_id).eq('storage_path', media.storage_path);
    if (error) {
      console.error('[deen-audio-delete]', error);
      return { ok: false, error: 'The file was removed, but its audio record could not be deleted.' };
    }
  }
  if (media.media_type === 'image' && media.entry_id) {
    const { error } = await auth.sb.from('deen_entries').update({ featured_image_path: null })
      .eq('id', media.entry_id).eq('featured_image_path', media.storage_path);
    if (error) {
      console.error('[deen-image-unlink]', error);
      return { ok: false, error: 'The file was removed, but the entry image reference could not be cleared.' };
    }
  }
  if (media.media_type === 'image' && media.sunnah_entry_id) {
    const { error } = await auth.sb.from('sunnah_entries').update({ featured_image_path: null })
      .eq('id', media.sunnah_entry_id).eq('featured_image_path', media.storage_path);
    if (error) {
      console.error('[sunnah-image-unlink]', error);
      return { ok: false, error: 'The file was removed, but the Sunnah image reference could not be cleared.' };
    }
  }
  const { error } = await auth.sb.from('deen_media_assets').delete().eq('id', parsed.data);
  if (error) {
    console.error('[deen-media-delete]', error);
    return { ok: false, error: 'The file was removed, but its media record could not be deleted.' };
  }
  revalidatePath('/admin/media');
  return { ok: true, data: null };
}

export async function inviteAdmin(raw: unknown): Promise<ActionResult<{ status: 'invited' | 'added' }>> {
  const parsed = z.object({ email: emailSchema, role: adminRoleSchema }).safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid invitation.' };
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: 'Admin invitations are unavailable until the server service-role key is configured.' };
  }

  const service = createAdminClient();
  const existing = await findAuthUserByEmail(service, parsed.data.email);
  if (existing.error) {
    console.error('[admin-invite-user-lookup]', existing.error);
    return { ok: false, error: 'Could not check whether this email already has an account.' };
  }

  if (existing.user) {
    return addExistingAdmin(service, auth, existing.user.id, parsed.data.role);
  }

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  const { data, error } = await service.auth.admin.inviteUserByEmail(parsed.data.email, {
    ...(baseUrl ? { redirectTo: `${baseUrl}/auth/callback?next=%2Fadmin` } : {}),
  });
  if (error || !data.user) {
    if (error) console.error('[admin-invite]', error);
    const raced = await findAuthUserByEmail(service, parsed.data.email);
    if (raced.error) {
      console.error('[admin-invite-user-lookup-retry]', raced.error);
      return { ok: false, error: 'The invite failed, and the account could not be checked. Please retry or inspect the server logs.' };
    }
    if (raced.user) return addExistingAdmin(service, auth, raced.user.id, parsed.data.role);
    return { ok: false, error: error
      ? `Could not send invitation: ${error.message}`
      : 'Supabase did not return an invitation account.' };
  }

  const userId = data.user.id;
  const { error: profileError } = await service.from('profiles').update({ role: 'admin' }).eq('id', userId);
  if (profileError) {
    console.error('[admin-invite-profile]', profileError);
    const cleanup = await service.auth.admin.deleteUser(userId);
    if (cleanup.error) console.error('[admin-invite-cleanup]', cleanup.error);
    return { ok: false, error: 'The invite was created, but administrator setup failed. Please retry after resolving the profile issue.' };
  }

  const { error: membershipError } = await auth.sb.from('admin_memberships').insert({
    user_id: userId,
    role: parsed.data.role,
    is_active: true,
    invited_by: auth.user.id,
  });
  if (membershipError) {
    console.error('[admin-invite-membership]', membershipError);
    const { error: resetProfileError } = await service.from('profiles').update({ role: 'user' }).eq('id', userId);
    if (resetProfileError) console.error('[admin-invite-profile-cleanup]', resetProfileError);
    const cleanup = await service.auth.admin.deleteUser(userId);
    if (cleanup.error) console.error('[admin-invite-cleanup]', cleanup.error);
    return { ok: false, error: 'The invitation could not be fully configured. No admin access was granted.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/administrators');
  return { ok: true, data: { status: 'invited' } };
}

export async function listAdminMemberships(): Promise<ActionResult<Array<{
  user_id: string;
  email: string;
  role: 'super_admin' | 'content_admin' | 'community_moderator' | 'support_admin' | 'read_only_admin' | 'reviewer';
  is_active: boolean;
  created_at: string;
}>>> {
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: 'Administrator email lookup is unavailable until the server service-role key is configured.' };
  }
  const service = createAdminClient();
  const { data, error } = await auth.sb.from('admin_memberships')
    .select('user_id,role,is_active,created_at').order('created_at');
  if (error) {
    console.error('[admin-membership-list]', error);
    return { ok: false, error: 'Could not load administrator memberships.' };
  }
  const lookups = await Promise.all((data ?? []).map(async (membership) => ({
    membership,
    result: await service.auth.admin.getUserById(membership.user_id),
  })));
  const failedLookup = lookups.find(({ result }) => result.error || !result.data.user);
  if (failedLookup) {
    if (failedLookup.result.error) console.error('[admin-user-lookup]', failedLookup.result.error);
    return { ok: false, error: 'Could not load administrator account details.' };
  }
  return {
    ok: true,
    data: lookups.map(({ membership, result }) => ({
      user_id: membership.user_id,
      email: result.data.user?.email ?? '',
      role: membership.role,
      is_active: membership.is_active,
      created_at: membership.created_at,
    })),
  };
}

export async function updateAdminMembership(raw: unknown): Promise<ActionResult<null>> {
  const parsed = membershipSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid administrator update.' };
  const auth = await authorizeSuperAdmin();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (parsed.data.user_id === auth.user.id) {
    return { ok: false, error: 'You cannot change your own administrator role or activation status.' };
  }

  const service = createAdminClient();
  const { count, error: countError } = await auth.sb
    .from('admin_memberships')
    .select('user_id', { count: 'exact', head: true })
    .eq('role', 'super_admin')
    .eq('is_active', true);
  if (countError) {
    console.error('[admin-membership-count]', countError);
    return { ok: false, error: 'Could not verify active owner accounts.' };
  }
  const { data: target, error: targetError } = await auth.sb
    .from('admin_memberships')
    .select('role,is_active')
    .eq('user_id', parsed.data.user_id)
    .maybeSingle();
  if (targetError) {
    console.error('[admin-membership-read]', targetError);
    return { ok: false, error: 'Could not load this administrator.' };
  }
  if (!target) return { ok: false, error: 'Administrator account not found.' };
  const removesLastOwner = target.role === 'super_admin' && target.is_active
    && (parsed.data.role !== 'super_admin' || !parsed.data.is_active)
    && (count ?? 0) <= 1;
  if (removesLastOwner) return { ok: false, error: 'At least one active Super Admin must remain.' };

  const { error } = await auth.sb.from('admin_memberships')
    .update({ role: parsed.data.role, is_active: parsed.data.is_active })
    .eq('user_id', parsed.data.user_id);
  if (error) {
    console.error('[admin-membership-update]', error);
    return { ok: false, error: 'Could not update this administrator.' };
  }
  const { error: profileError } = await service.from('profiles')
    .update({ role: parsed.data.is_active ? 'admin' : 'user' })
    .eq('id', parsed.data.user_id);
  if (profileError) {
    console.error('[admin-membership-profile]', profileError);
    return { ok: false, error: 'Role access was updated, but the account profile could not be synchronized.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/administrators');
  return { ok: true, data: null };
}
