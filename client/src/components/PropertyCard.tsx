import { Link } from 'react-router-dom';
import { DoorOpen, MapPin } from 'lucide-react';
import type { PropertySummary } from '../types';
import { Card } from './ui/Card';

type Props = {
  property: PropertySummary;
  variant?: 'grid' | 'list';
};

export function PropertyCard({ property, variant = 'grid' }: Props) {
  const rooms = property._count?.rooms ?? 0;
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-white">{property.name}</h3>
        <span className="flex shrink-0 items-center gap-1 rounded-lg bg-slate-950/80 px-2 py-0.5 text-[11px] text-slate-400">
          <DoorOpen className="h-3.5 w-3.5" />
          {rooms} rooms
        </span>
      </div>
      {(property.address || property.city) && (
        <p className="mt-2 flex items-start gap-1.5 text-sm text-slate-500">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {[property.address, property.city].filter(Boolean).join(', ') || '—'}
          </span>
        </p>
      )}
    </>
  );

  if (variant === 'list') {
    return (
      <Link to={`/properties/${property.id}`}>
        <Card className="border-slate-800/80 p-4 transition hover:border-cyan-500/30 hover:bg-slate-900/60">
          {inner}
        </Card>
      </Link>
    );
  }

  return (
    <Link to={`/properties/${property.id}`}>
      <Card className="h-full border-slate-800/80 p-4 transition hover:border-cyan-500/30 hover:bg-slate-900/60">
        {inner}
      </Card>
    </Link>
  );
}
