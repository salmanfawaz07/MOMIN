'use client';

import { useEffect, useState } from 'react';
import { deleteDeenCategory, saveDeenCategory } from '@/app/admin/actions';
import { Button, EmptyState, Field, Input, Select, Textarea, useToast } from '@/components/ui';
import { createClient } from '@/lib/supabase/client';

type Role = 'super_admin' | 'content_admin' | 'reviewer';
type Category = { id: string; content_type: 'dhikr' | 'dua'; slug: string; display_order: number; name: string; description: string };
type Editor = Omit<Category, 'id'> & { id?: string };
const empty: Editor = { content_type: 'dhikr', slug: '', display_order: 0, name: '', description: '' };

export default function AdminCategoriesPage() {
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [role, setRole] = useState<Role | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const sb = createClient();
    const [roleResult, categoriesResult, translationsResult] = await Promise.all([
      sb.rpc('current_admin_role'),
      sb.from('deen_categories').select('id,content_type,slug,display_order').is('deleted_at', null).order('content_type').order('display_order'),
      sb.from('deen_category_translations').select('category_id,name,description').eq('locale', 'en'),
    ]);
    const error = roleResult.error || categoriesResult.error || translationsResult.error;
    if (error) {
      console.error('[admin-categories-load]', error);
      toast('error', 'Could not load categories.');
      return;
    }
    if (roleResult.data === 'super_admin' || roleResult.data === 'content_admin' || roleResult.data === 'reviewer') setRole(roleResult.data);
    const translationMap = new Map((translationsResult.data ?? []).map((row) => [row.category_id, row]));
    setCategories((categoriesResult.data ?? []).map((row) => ({
      ...row,
      ...(translationMap.get(row.id) ?? { name: row.slug, description: '' }),
    })) as Category[]);
  };
  useEffect(() => { void load(); }, []);

  const save = async () => {
    if (!editor) return;
    setBusy(true);
    const result = await saveDeenCategory(editor);
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', 'Category saved.');
    setEditor(null);
    await load();
  };

  const archive = async (category: Category) => {
    if (!window.confirm(`Archive “${category.name}”? Published entries must be moved or unpublished first.`)) return;
    setBusy(true);
    const result = await deleteDeenCategory(category.id);
    setBusy(false);
    if (!result.ok) {
      toast('error', result.error);
      return;
    }
    toast('ok', 'Category archived.');
    await load();
  };

  return (
    <div className="animate-rise space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="eyebrow">Library structure</p><h1 className="serif mt-1 text-4xl">Categories</h1></div>
        {role !== 'reviewer' && <Button variant="primary" onClick={() => setEditor({ ...empty })}>New category</Button>}
      </header>
      {categories.length === 0 ? <EmptyState title="No categories found" /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {categories.map((category) => (
            <section key={category.id} className="card flex items-start justify-between gap-3 p-4">
              <div><p className="eyebrow">{category.content_type} · position {category.display_order}</p><h2 className="mt-1 font-medium">{category.name}</h2><p className="mt-1 text-xs text-muted">{category.description || category.slug}</p></div>
              <div className="flex gap-2">
                {role !== 'reviewer' && <Button size="sm" onClick={() => setEditor(category)}>Edit</Button>}
                {role === 'super_admin' && <Button size="sm" variant="danger" loading={busy} onClick={() => void archive(category)}>Archive</Button>}
              </div>
            </section>
          ))}
        </div>
      )}
      {editor && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 sm:p-8">
          <section role="dialog" aria-modal="true" aria-label="Edit Deen category" className="mx-auto max-w-xl space-y-4 rounded-lg border border-line/15 bg-surface p-5 sm:p-7">
            <header><p className="eyebrow">Deen library</p><h2 className="serif text-3xl">{editor.id ? 'Edit category' : 'New category'}</h2></header>
            <Field label="Content type">{(id) => <Select id={id} disabled={Boolean(editor.id)} value={editor.content_type} onChange={(event) => setEditor({ ...editor, content_type: event.target.value as Editor['content_type'] })}><option value="dhikr">Dhikr</option><option value="dua">Dua</option></Select>}</Field>
            <Field label="Name">{(id) => <Input id={id} maxLength={160} value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })} />}</Field>
            <Field label="Slug">{(id) => <Input id={id} maxLength={100} value={editor.slug} onChange={(event) => setEditor({ ...editor, slug: event.target.value })} />}</Field>
            <Field label="Display order">{(id) => <Input id={id} type="number" min="0" max="10000" value={editor.display_order} onChange={(event) => setEditor({ ...editor, display_order: Number(event.target.value) })} />}</Field>
            <Field label="Description">{(id) => <Textarea id={id} maxLength={1000} value={editor.description} onChange={(event) => setEditor({ ...editor, description: event.target.value })} />}</Field>
            <footer className="flex gap-2"><Button variant="primary" loading={busy} onClick={() => void save()}>Save category</Button><Button onClick={() => setEditor(null)}>Cancel</Button></footer>
          </section>
        </div>
      )}
    </div>
  );
}
