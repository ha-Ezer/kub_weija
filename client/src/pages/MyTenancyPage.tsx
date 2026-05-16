import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Building2,
  Calendar,
  ExternalLink,
  FileText,
  MapPin,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { TenantDocumentUploadModal } from '../components/TenantDocumentUploadModal';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { formatDisplayDate, formatGhc } from '../lib/format';
import {
  fetchMyTenancies,
  removeTenancyDocument,
  type MyTenancyDetail,
} from '../services/tenancies';

type DisplayPayment = {
  id: string;
  recordedAt: string;
  amount: number;
  reference: string;
  detail?: string;
};

function safeFormatMoney(amount: string | number, currency: string | undefined): string {
  const n = Number(typeof amount === 'string' ? parseFloat(amount) : amount);
  const code = currency && /^[A-Z]{3}$/.test(currency) ? currency : 'GHS';
  try {
    return new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(n) ? n : 0);
  } catch {
    return `${code} ${formatGhc(n)}`;
  }
}

/** Legacy: payments were appended to `notes` before `TenancyPayment` existed. */
function parsePaymentsFromNotes(notes: string | null | undefined): DisplayPayment[] {
  if (!notes?.trim()) return [];
  const re = /^\[Payment ([^\]]+)\]\s+([\d.]+)\s+-\s+(.+)$/;
  const out: DisplayPayment[] = [];
  let i = 0;
  for (const line of notes.split('\n')) {
    const m = line.trim().match(re);
    if (!m) continue;
    const [, iso, amountStr, tail] = m;
    const parts = tail.split(' - ');
    const reference = (parts[0] ?? '').trim() || '—';
    const detail = parts.length > 1 ? parts.slice(1).join(' - ').trim() : undefined;
    out.push({
      id: `${iso}-${i++}`,
      recordedAt: iso,
      amount: parseFloat(amountStr),
      reference,
      detail,
    });
  }
  return out.sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
}

/** Same payment may exist as a DB row and a legacy `[Payment …]` line — keep one row (prefer API). */
function paymentMatchKey(p: DisplayPayment): string {
  const t = new Date(p.recordedAt).getTime();
  if (Number.isNaN(t)) return p.id;
  const bucket = Math.floor(t / 1000);
  const ref = (p.reference ?? '').trim();
  const amt = p.amount.toFixed(2);
  return `${bucket}|${amt}|${ref}`;
}

function mergePaymentsDedupingLegacy(api: DisplayPayment[], legacy: DisplayPayment[]): DisplayPayment[] {
  const m = new Map<string, DisplayPayment>();
  for (const p of legacy) {
    m.set(paymentMatchKey(p), p);
  }
  for (const p of api) {
    m.set(paymentMatchKey(p), p);
  }
  return [...m.values()].sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
}

function statusPresentation(row: MyTenancyDetail): { label: string; className: string } {
  const sl = row.statusLabel;
  if (sl === 'EXPIRED' || row.status === 'TERMINATED') {
    return { label: 'Ended', className: 'bg-slate-600/40 text-slate-200 ring-slate-500/30' };
  }
  if (sl === 'EXPIRING_SOON') {
    return { label: 'Expiring soon', className: 'bg-amber-500/15 text-amber-200 ring-amber-500/25' };
  }
  return { label: 'Active', className: 'bg-emerald-500/15 text-emerald-200 ring-emerald-500/25' };
}

function sortTenanciesForPicker(list: MyTenancyDetail[]): MyTenancyDetail[] {
  return [...list].sort((a, b) => {
    const aw = a.status === 'ACTIVE' ? 0 : 1;
    const bw = b.status === 'ACTIVE' ? 0 : 1;
    if (aw !== bw) return aw - bw;
    return new Date(b.startDate).getTime() - new Date(a.startDate).getTime();
  });
}

export function MyTenancyPage() {
  const toast = useToast();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const tenancyFromUrl = searchParams.get('tenancy');
  const [rows, setRows] = useState<MyTenancyDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMyTenancies();
      setRows(list);
      const sorted = sortTenanciesForPicker(list);
      setSelectedId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        return sorted[0]?.id ?? null;
      });
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load your tenancy', 'error');
      setRows([]);
      setSelectedId(null);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!tenancyFromUrl || !rows.length) return;
    if (rows.some((t) => t.id === tenancyFromUrl)) {
      setSelectedId(tenancyFromUrl);
    }
  }, [tenancyFromUrl, rows]);

  const sorted = useMemo(() => sortTenanciesForPicker(rows), [rows]);
  const selected = sorted.find((t) => t.id === selectedId) ?? sorted[0] ?? null;
  const currency = selected?.room.property.organization?.currency;

  const displayPayments = useMemo((): DisplayPayment[] => {
    const api = (selected?.payments ?? []).map((p) => ({
      id: p.id,
      recordedAt: p.recordedAt,
      amount: Number(p.amount),
      reference: p.reference?.trim() || '—',
      detail: p.notes?.trim() || undefined,
    }));
    const legacy = parsePaymentsFromNotes(selected?.notes);
    return mergePaymentsDedupingLegacy(api, legacy);
  }, [selected?.payments, selected?.notes]);

  const openDocument = (url: string) => {
    window.open(url.trim(), '_blank', 'noopener,noreferrer');
  };

  const handleRemoveDocument = async (docId: string) => {
    if (!selected) return;
    if (!window.confirm('Remove this document from your lease?')) return;
    setDeletingId(docId);
    try {
      await removeTenancyDocument(selected.id, docId);
      toast.push('Document removed', 'success');
      await load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Could not remove document', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-500">Loading…</div>
    );
  }

  if (!selected) {
    return (
      <div className="mx-auto max-w-lg">
        <Card>
          <h1 className="text-lg font-semibold text-white">My tenancy</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            You are not linked to any lease on this account yet. When your landlord assigns you to a room, your
            tenancy details, documents, and payment history will appear here.
          </p>
        </Card>
      </div>
    );
  }

  const st = statusPresentation(selected);
  const balance = Number(selected.balance);
  const balanceLabel =
    balance > 0
      ? `Balance due: ${safeFormatMoney(balance, currency)}`
      : balance < 0
        ? `Credit: ${safeFormatMoney(Math.abs(balance), currency)}`
        : 'Fully paid up';

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white">My tenancy</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Your room, lease summary, documents shared with you, and payments recorded by your property team.
        </p>
      </header>

      {sorted.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">Lease</span>
          {sorted.map((t) => (
            <Button
              key={t.id}
              variant={t.id === selected.id ? 'primary' : 'secondary'}
              className="py-2 text-xs"
              onClick={() => setSelectedId(t.id)}
            >
              {t.room.property.name} · {t.room.roomNumber}
            </Button>
          ))}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Room {selected.room.roomNumber}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-400">
                <Building2 className="h-4 w-4 shrink-0 opacity-80" />
                {selected.room.property.name}
              </p>
            </div>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${st.className}`}
            >
              {st.label}
            </span>
          </div>

          {selected.room.property.address ? (
            <p className="mt-4 flex items-start gap-2 text-sm text-slate-300">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
              {selected.room.property.address}
            </p>
          ) : null}

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-6">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Start</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-100">
                <Calendar className="h-4 w-4 text-slate-500" />
                {formatDisplayDate(selected.startDate)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">End</p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-100">
                <Calendar className="h-4 w-4 text-slate-500" />
                {formatDisplayDate(selected.endDate)}
              </p>
            </div>
          </div>

          {selected.daysRemaining !== null && selected.status === 'ACTIVE' && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
                selected.statusLabel === 'EXPIRING_SOON'
                  ? 'border-amber-500/25 bg-amber-500/10 text-amber-100'
                  : 'border-cyan-500/20 bg-cyan-500/5 text-cyan-100'
              }`}
            >
              {selected.daysRemaining > 0
                ? `${selected.daysRemaining} days remaining on this lease`
                : 'This lease has reached its end date'}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-white">Payment summary</h2>
          <p className="mt-1 text-sm text-slate-500">Totals recorded for this lease ({currency ?? 'GHS'}).</p>

          <div className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Monthly rent</p>
              <p className="mt-1 text-xl font-bold text-white">{safeFormatMoney(selected.monthlyRent, currency)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Balance</p>
              <p className="mt-1 text-xl font-bold text-white">{safeFormatMoney(balance, currency)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Total due</p>
              <p className="mt-1 text-sm font-medium text-slate-200">{safeFormatMoney(selected.totalDue, currency)}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Total paid</p>
              <p className="mt-1 text-sm font-medium text-slate-200">{safeFormatMoney(selected.totalPaid, currency)}</p>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/40 px-4 py-3 text-sm text-slate-300">
            <Wallet className="h-4 w-4 shrink-0 text-cyan-400/80" />
            {balanceLabel}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Documents</h2>
              <p className="mt-1 text-sm text-slate-500">Lease files from you and your property team.</p>
            </div>
            {selected.status === 'ACTIVE' ? (
              <Button variant="secondary" className="py-2 text-xs" type="button" onClick={() => setUploadOpen(true)}>
                <Upload className="h-3.5 w-3.5" />
                Upload
              </Button>
            ) : null}
          </div>

          {selected.documents.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">No documents yet.</p>
          ) : (
            <ul className="mt-6 divide-y divide-slate-800/80">
              {selected.documents.map((doc) => {
                const canRemove = Boolean(user?.id && doc.uploadedByUserId === user.id);
                return (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                    <div className="flex min-w-0 items-start gap-3">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-100">{doc.title}</p>
                        <p className="text-xs text-slate-500">
                          {doc.fileType.replace(/_/g, ' ')} · {formatDisplayDate(doc.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        className="py-2 text-xs"
                        type="button"
                        onClick={() => openDocument(doc.fileUrl)}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open
                      </Button>
                      {canRemove ? (
                        <Button
                          variant="ghost"
                          className="py-2 text-xs text-rose-300 hover:text-rose-200"
                          type="button"
                          disabled={deletingId === doc.id}
                          onClick={() => void handleRemoveDocument(doc.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {deletingId === doc.id ? '…' : 'Remove'}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-4 text-xs text-slate-600">
            You can remove only files you uploaded. Managers can remove any file from the room ledger.
          </p>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-white">Payment history</h2>
          <p className="mt-1 text-sm text-slate-500">Individual receipts logged when payments are recorded.</p>

          {displayPayments.length === 0 ? (
            <p className="mt-6 text-sm text-slate-500">
              No itemized payments yet. Totals above still reflect your lease balance.
            </p>
          ) : (
            <ul className="mt-6 space-y-3">
              {displayPayments.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-slate-800/60 bg-slate-950/30 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-100">{formatDisplayDate(p.recordedAt)}</p>
                    <p className="text-xs text-slate-500">
                      Ref: {p.reference}
                      {p.detail ? ` · ${p.detail}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-emerald-300/90">
                      +{safeFormatMoney(p.amount, currency)}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-slate-600">Posted</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <TenantDocumentUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        tenancyId={selected.id}
        onUploaded={() => void load()}
      />
    </div>
  );
}
