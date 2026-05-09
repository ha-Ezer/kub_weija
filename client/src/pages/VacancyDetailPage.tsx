import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getPublicVacancy } from '../services/publicVacancies';
import { createBid } from '../services/bids';
import { formatDisplayDate, formatGhc } from '../lib/format';
import { resolveAppRole } from '../lib/nav';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';

export function VacancyDetailPage() {
  const { vacancyId } = useParams<{ vacancyId: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const role = resolveAppRole(user);
  const isAgent = role === 'REAL_ESTATE_AGENT';

  const [rent, setRent] = useState('');
  const [moveIn, setMoveIn] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-vacancy', vacancyId],
    queryFn: () => getPublicVacancy(vacancyId!),
    enabled: Boolean(vacancyId),
  });

  async function onBid(e: React.FormEvent) {
    e.preventDefault();
    if (!vacancyId || !data?.allowBidding) return;
    const proposedRent = parseFloat(rent);
    if (!Number.isFinite(proposedRent) || proposedRent <= 0) {
      toast.push('Enter a valid proposed rent', 'error');
      return;
    }
    if (!moveIn) {
      toast.push('Choose a proposed move-in date', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const iso = new Date(moveIn + 'T12:00:00').toISOString();
      await createBid({
        vacancyAdId: vacancyId,
        proposedRent,
        proposedMoveIn: iso,
        notes: notes.trim() || undefined,
      });
      toast.push('Bid submitted', 'success');
      setRent('');
      setNotes('');
      void qc.invalidateQueries({ queryKey: ['public-vacancy', vacancyId] });
      void qc.invalidateQueries({ queryKey: ['my-bids'] });
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not submit bid', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (!vacancyId) {
    return (
      <Card className="border-slate-800/80 p-6 text-sm text-slate-400">
        Missing listing id. <Link to="/vacancies" className="text-cyan-400">Back to listings</Link>
      </Card>
    );
  }

  if (isLoading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading…</div>;
  }

  if (error || !data) {
    return (
      <Card className="border-slate-800/80 p-6 text-sm text-red-300">
        {error instanceof Error ? error.message : 'Listing unavailable.'}{' '}
        <Link to="/vacancies" className="text-cyan-400">
          Browse vacancies
        </Link>
      </Card>
    );
  }

  const p = data.room.property;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/vacancies" className="text-xs font-medium text-cyan-400 hover:text-cyan-300">
            ← All vacancies
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white md:text-3xl">{p.name}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Room {data.room.roomNumber}
            {p.city ? ` · ${p.city}` : ''}
            {p.address ? ` · ${p.address}` : ''}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide text-slate-500">Asking rent</p>
          <p className="text-2xl font-bold text-white">₵ {formatGhc(data.askingRent)}</p>
          {data.commissionDisplay ? (
            <p className="mt-1 text-xs text-slate-500">Commission: {data.commissionDisplay}</p>
          ) : null}
          {typeof data.bidCount === 'number' ? (
            <p className="mt-1 text-xs text-slate-500">{data.bidCount} bid(s) so far</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="border-slate-800/80 p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-white">Details</h2>
          <dl className="mt-3 grid gap-2 text-sm text-slate-400 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase text-slate-500">Bedrooms</dt>
              <dd className="text-slate-200">{data.room.bedrooms}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-slate-500">Bathrooms</dt>
              <dd className="text-slate-200">{data.room.bathrooms}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-slate-500">Furnished</dt>
              <dd className="text-slate-200">{data.room.isFurnished ? 'Yes' : 'No'}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase text-slate-500">Listed until</dt>
              <dd className="text-slate-200">
                {data.advertisedUntil ? formatDisplayDate(data.advertisedUntil) : 'Open-ended'}
              </dd>
            </div>
          </dl>
          {data.description ? (
            <p className="mt-4 whitespace-pre-wrap text-sm text-slate-300">{data.description}</p>
          ) : null}
          {data.requirements?.length ? (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase text-slate-500">Requirements</p>
              <ul className="mt-2 list-inside list-disc text-sm text-slate-400">
                {data.requirements.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>

        <div className="space-y-4">
          {isAgent && data.allowBidding ? (
            <Card className="border-slate-800/80 p-5">
              <h2 className="text-sm font-semibold text-white">Submit a bid</h2>
              <p className="mt-1 text-xs text-slate-500">You are signed in as a real estate agent.</p>
              <form className="mt-4 space-y-3" onSubmit={(e) => void onBid(e)}>
                <Field
                  label="Proposed rent (GHS)"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={rent}
                  onChange={(e) => setRent(e.target.value)}
                />
                <Field label="Proposed move-in" type="date" required value={moveIn} onChange={(e) => setMoveIn(e.target.value)} />
                <Field label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                <Button variant="primary" type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Submit bid'}
                </Button>
              </form>
            </Card>
          ) : !user ? (
            <Card className="border-slate-800/80 p-5 text-sm text-slate-400">
              <Link to="/login" className="font-medium text-cyan-400">
                Sign in
              </Link>{' '}
              as an agent to bid on this listing.
            </Card>
          ) : !isAgent ? (
            <Card className="border-slate-800/80 p-5 text-sm text-slate-400">
              Only organization-linked real estate agents can bid. Your role: {role.replace(/_/g, ' ')}.
            </Card>
          ) : !data.allowBidding ? (
            <Card className="border-slate-800/80 p-5 text-sm text-slate-400">This listing is not accepting bids.</Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
