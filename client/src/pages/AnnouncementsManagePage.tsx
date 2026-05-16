import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAnnouncement,
  deleteAnnouncement,
  fetchAnnouncementsManage,
  type AnnouncementManageRow,
  type CreateAnnouncementPayload,
} from '../services/announcements';
import { fetchOrganizations } from '../services/organizations';
import { fetchProperties } from '../services/properties';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { formatDisplayDate } from '../lib/format';

const TARGET_OPTIONS = [
  { value: 'TENANT', label: 'Tenants' },
  { value: 'PROPERTY_MANAGER', label: 'Property managers' },
  { value: 'PROPERTY_OWNER', label: 'Property owners' },
] as const;

export function AnnouncementsManagePage() {
  const toast = useToast();
  const qc = useQueryClient();
  const [orgs, setOrgs] = useState<{ id: string; name: string }[]>([]);
  const [orgId, setOrgId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [audience, setAudience] = useState<'ORGANIZATION' | 'PROPERTY'>('ORGANIZATION');
  const [propertyId, setPropertyId] = useState('');
  const [publishAt, setPublishAt] = useState('');
  const [targetRoles, setTargetRoles] = useState<string[]>(['TENANT']);

  const loadOrgs = useCallback(async () => {
    const list = await fetchOrganizations();
    setOrgs(list.map((o) => ({ id: o.id, name: o.name })));
    setOrgId((prev) => {
      if (prev && list.some((o) => o.id === prev)) return prev;
      return list[0]?.id ?? '';
    });
  }, []);

  useEffect(() => {
    void loadOrgs().catch((e) => toast.push(e instanceof Error ? e.message : 'Failed to load orgs', 'error'));
  }, [loadOrgs, toast]);

  useEffect(() => {
    document.title = 'Bulletins (manage) · Kivah';
  }, []);

  const { data: properties = [] } = useQuery({
    queryKey: ['properties', orgId],
    queryFn: () => fetchProperties({ organizationId: orgId, limit: 200 }),
    enabled: Boolean(orgId),
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['announcements-manage', orgId],
    queryFn: () => fetchAnnouncementsManage(orgId),
    enabled: Boolean(orgId),
  });

  const canSubmit = useMemo(() => {
    if (!title.trim() || !content.trim() || !orgId) return false;
    if (audience === 'PROPERTY' && !propertyId) return false;
    return targetRoles.length > 0;
  }, [title, content, orgId, audience, propertyId, targetRoles]);

  function toggleRole(v: string) {
    setTargetRoles((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  }

  async function submitCreate() {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const payload: CreateAnnouncementPayload = {
        title: title.trim(),
        content: content.trim(),
        audience,
        organizationId: orgId,
        ...(audience === 'PROPERTY' && propertyId ? { propertyId } : {}),
        ...(publishAt ? { publishAt: new Date(publishAt).toISOString() } : {}),
        targetRoles,
      };
      await createAnnouncement(payload);
      toast.push('Bulletin created', 'success');
      setModalOpen(false);
      setTitle('');
      setContent('');
      setAudience('ORGANIZATION');
      setPropertyId('');
      setPublishAt('');
      setTargetRoles(['TENANT']);
      void qc.invalidateQueries({ queryKey: ['announcements-manage', orgId] });
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Create failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(row: AnnouncementManageRow) {
    if (!window.confirm(`Delete “${row.subject}”?`)) return;
    try {
      await deleteAnnouncement(row.id);
      toast.push('Deleted', 'success');
      void qc.invalidateQueries({ queryKey: ['announcements-manage', orgId] });
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Delete failed', 'error');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Bulletins</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-400">
            Compose organization or property notices. Tenants see bulletins in their inbox when published.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-[12rem] flex-col gap-1 text-xs font-medium uppercase tracking-wide text-slate-500">
            Organization
            <select
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
              className="rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <Button variant="primary" type="button" className="py-2.5" onClick={() => setModalOpen(true)} disabled={!orgId}>
            New bulletin
          </Button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <Card className="overflow-hidden border-slate-800/80 p-0">
          <div className="divide-y divide-slate-800/80">
            {rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No bulletins yet.</div>
            ) : (
              rows.map((r) => (
                <div key={r.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-white">{r.subject}</p>
                    <p className="text-xs text-slate-500">
                      {r.isPublished ? 'Published' : 'Draft'} · {formatDisplayDate(r.publishAt)} ·{' '}
                      {r._count?.reads ?? 0} read(s)
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Audience: {r.targetRoles?.length ? r.targetRoles.join(', ') : 'Tenants'}
                      {r.properties?.length ? ` · ${r.properties.map((p) => p.property.name).join(', ')}` : ' · Org-wide'}
                    </p>
                  </div>
                  <Button variant="danger" className="shrink-0 py-2 text-xs" type="button" onClick={() => void onDelete(r)}>
                    Delete
                  </Button>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        title="New bulletin"
        onClose={() => {
          if (!busy) setModalOpen(false);
        }}
        wide
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" type="button" disabled={busy || !canSubmit} onClick={() => void submitCreate()}>
              {busy ? 'Saving…' : 'Publish'}
            </Button>
          </>
        }
      >
        <div className="space-y-4 px-5 py-4">
          <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-500/20 focus:ring-2"
            />
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
            Message
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-500/20 focus:ring-2"
            />
          </label>
          <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
            Scope
            <select
              value={audience}
              onChange={(e) => {
                const v = e.target.value as 'ORGANIZATION' | 'PROPERTY';
                setAudience(v);
                if (v === 'ORGANIZATION') setPropertyId('');
              }}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-500/20 focus:ring-2"
            >
              <option value="ORGANIZATION">Whole organization</option>
              <option value="PROPERTY">Single property</option>
            </select>
          </label>
          {audience === 'PROPERTY' ? (
            <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
              Property
              <select
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-500/20 focus:ring-2"
              >
                <option value="">Select…</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium uppercase tracking-wide text-slate-500">Who should be notified</legend>
            <div className="flex flex-wrap gap-3">
              {TARGET_OPTIONS.map((o) => (
                <label key={o.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={targetRoles.includes(o.value)}
                    onChange={() => toggleRole(o.value)}
                    className="rounded border-slate-600"
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
            Publish at (optional — leave empty for now)
            <input
              type="datetime-local"
              value={publishAt}
              onChange={(e) => setPublishAt(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none ring-cyan-500/20 focus:ring-2"
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
