import { Card } from '../components/ui/Card';

type Props = {
  title: string;
  workUnits?: string;
};

export function ComingSoonPage({ title, workUnits }: Props) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-slate-400">This feature is coming soon to Kivah.</p>
      </div>
      <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
        {workUnits ? (
          <>
            Tracked in backend/frontend work units: <span className="font-mono text-cyan-400/90">{workUnits}</span>
          </>
        ) : (
          'Coming soon.'
        )}
      </Card>
    </div>
  );
}
