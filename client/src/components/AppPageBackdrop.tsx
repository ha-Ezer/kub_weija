import { TenancyDoodleBackground } from './TenancyDoodleBackground';

export type AppPageBackdropRadial = 'login' | 'register' | 'app' | 'none';

const RADIAL: Record<Exclude<AppPageBackdropRadial, 'none'>, string> = {
  login:
    'pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/30 via-slate-950 to-slate-950',
  register:
    'pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] from-indigo-900/35 via-slate-950 to-slate-950',
  app: 'pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-900/22 via-slate-950 to-slate-950',
};

type Props = {
  variant?: 'default' | 'subtle';
  /** Soft vignette behind doodle icons (matches sign-in / register presets). */
  radialPreset?: AppPageBackdropRadial;
};

/**
 * Full-viewport decorative layer: optional radial wash + tenancy doodle SVG.
 * Parent must be `position: relative` (and usually `overflow-hidden`).
 */
export function AppPageBackdrop({ variant = 'subtle', radialPreset = 'app' }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {radialPreset !== 'none' ? <div className={RADIAL[radialPreset]} /> : null}
      <TenancyDoodleBackground variant={variant} />
    </div>
  );
}
