import type { ReactNode } from 'react';

const tones = {
  cyan: 'from-cyan-500/20 to-slate-900/80 ring-cyan-500/20',
  emerald: 'from-emerald-500/20 to-slate-900/80 ring-emerald-500/20',
  amber: 'from-amber-500/20 to-slate-900/80 ring-amber-500/20',
  violet: 'from-violet-500/20 to-slate-900/80 ring-violet-500/20',
  rose: 'from-rose-500/20 to-slate-900/80 ring-rose-500/20',
} as const;

type Tone = keyof typeof tones;

type Props = {
  title: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: Tone;
};

export function StatCard({ title, value, icon, tone = 'cyan' }: Props) {
  return (
    <div
      className={`rounded-2xl border border-slate-800/80 bg-gradient-to-br p-4 ring-1 ${tones[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-white">{value}</div>
        </div>
        <div className="rounded-xl bg-slate-950/80 p-2.5 text-cyan-400/90">{icon}</div>
      </div>
    </div>
  );
}
