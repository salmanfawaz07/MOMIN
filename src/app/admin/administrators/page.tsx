'use client';

import { useEffect, useState } from 'react';
import { inviteAdmin, listAdminMemberships, updateAdminMembership } from '@/app/admin/actions';
import { Button, EmptyState, Field, Input, Select, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type AdminRole = 'super_admin' | 'content_admin' | 'community_moderator' | 'support_admin' | 'read_only_admin' | 'reviewer';
type Member = { user_id: string; email: string; role: AdminRole; is_active: boolean; created_at: string };

export default function AdministratorsPage() {
  const toast = useToast();
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminRole>('content_admin');
  const [currentUserId, setCurrentUserId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const result = await listAdminMemberships();
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    setMembers(result.data);
  };
  useEffect(() => { void load(); }, []);

  const invite = async () => {
    setBusy(true);
    const result = await inviteAdmin({ email, role });
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', result.data.status === 'invited'
      ? `Invitation sent to ${email}.`
      : `${email} now has administrator access.`);
    setEmail('');
    await load();
  };

  const update = async (member: Member, nextRole: AdminRole, isActive: boolean) => {
    setBusy(true);
    const result = await updateAdminMembership({ user_id: member.user_id, role: nextRole, is_active: isActive });
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', 'Administrator membership updated.');
    await load();
  };

  useEffect(() => {
    createClient().auth.getUser().then(({ data, error }) => {
      if (error) console.error('[admin-current-user]', error);
      if (data.user) setCurrentUserId(data.user.id);
    });
  }, []);

  return (
    <div className="animate-rise space-y-6">
      <header><p className="eyebrow">Access control</p><h1 className="serif mt-1 text-4xl">Administrators</h1><p className="mt-2 max-w-2xl text-sm text-muted">Send an email invitation to a new account, or grant administrator access to an existing account. Existing accounts can sign in immediately.</p></header>
      <section className="card space-y-4 p-5">
        <h2 className="serif text-2xl">Invite administrator</h2>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-end">
          <Field label="Email">{(id) => <Input id={id} type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />}</Field>
          <Field label="Role">{(id) => <Select id={id} value={role} onChange={(event) => setRole(event.target.value as AdminRole)}><option value="content_admin">Content Admin</option><option value="community_moderator">Community Moderator</option><option value="support_admin">Support Admin</option><option value="read_only_admin">Read-only Admin</option><option value="reviewer">Reviewer</option><option value="super_admin">Super Admin</option></Select>}</Field>
          <Button variant="primary" loading={busy} disabled={!email.trim()} onClick={() => void invite()}>Add administrator</Button>
        </div>
      </section>
      {members.length === 0 ? <EmptyState title="No administrator memberships" /> : (
        <div className="space-y-3">
          {members.map((member) => {
            const self = member.user_id === currentUserId;
            return (
              <section key={member.user_id} className="card grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_200px_180px] sm:items-center">
                <div className="min-w-0"><p className="truncate font-medium">{member.email || 'Email unavailable'}</p><p className="mt-1 truncate text-xs text-muted">{member.user_id}{self ? ' · You' : ''}</p></div>
                <Field label="Role">{(id) => <Select id={id} disabled={busy || self} value={member.role} onChange={(event) => void update(member, event.target.value as AdminRole, member.is_active)}><option value="content_admin">Content Admin</option><option value="community_moderator">Community Moderator</option><option value="support_admin">Support Admin</option><option value="read_only_admin">Read-only Admin</option><option value="reviewer">Reviewer</option><option value="super_admin">Super Admin</option></Select>}</Field>
                <Field label="Membership">{(id) => <Select id={id} disabled={busy || self} value={String(member.is_active)} onChange={(event) => void update(member, member.role, event.target.value === 'true')}><option value="true">Active</option><option value="false">Inactive</option></Select>}</Field>
              </section>
            );
          })}
        </div>
      )}
      <p className="text-xs leading-5 text-muted">You cannot change your own role or deactivate yourself from this screen. The database prevents removal of the final active Super Admin.</p>
    </div>
  );
}
