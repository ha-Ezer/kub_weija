import { Card } from '../components/ui/Card';

export function AuditPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Audit log</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Immutable record of sensitive changes — wired up once the Nest audit module is enabled for this deployment.
        </p>
      </div>

      <Card>
        <p className="text-sm text-slate-400">
          Audit streaming is not connected in this build. After the backend exposes audit endpoints, this page will list
          events with filters and payload diffs.
        </p>
      </Card>
    </div>
  );
}
