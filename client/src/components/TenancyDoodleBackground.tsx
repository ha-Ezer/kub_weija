import { useId, type ReactNode } from 'react';

type Props = {
  variant?: 'default' | 'subtle';
};

const VB = 48;
const SW = 1.1;

/** Bump drawn size vs stored `sc`. Clamped between “tiny texture” and original grid-sized icons. */
function renderScale(base: number): number {
  return Math.min(0.74, Math.max(0.48, base * 1.62));
}

type Placement = {
  sym: string;
  x: number;
  y: number;
  sc: number;
  r: number;
  alt?: boolean;
};

/**
 * Scattered tenancy line icons — multiple variants per motif, varied scale/rotation, no grid.
 */
export function TenancyDoodleBackground({ variant = 'default' }: Props) {
  const raw = useId();
  const pid = raw.replace(/:/g, '');
  const strokeA = variant === 'subtle' ? 'rgba(148,163,184,0.24)' : 'rgba(165,243,252,0.26)';
  const strokeB = variant === 'subtle' ? 'rgba(148,163,184,0.16)' : 'rgba(186,230,253,0.18)';

  /** Hand-tuned scatter inside tile (not grid-aligned). */
  const placements: Placement[] = [
    { sym: 'house1', x: 38, y: 28, sc: 0.38, r: -14, alt: false },
    { sym: 'key2', x: 112, y: 18, sc: 0.32, r: 38, alt: true },
    { sym: 'doc1', x: 168, y: 44, sc: 0.34, r: -6, alt: false },
    { sym: 'flat2', x: 248, y: 22, sc: 0.36, r: 8, alt: true },
    { sym: 'lock1', x: 312, y: 52, sc: 0.4, r: -22, alt: false },
    { sym: 'door2', x: 402, y: 30, sc: 0.35, r: 11, alt: true },
    { sym: 'couch1', x: 28, y: 118, sc: 0.33, r: 6, alt: true },
    { sym: 'bed2', x: 98, y: 132, sc: 0.36, r: -9, alt: false },
    { sym: 'shower1', x: 182, y: 108, sc: 0.34, r: 16, alt: false },
    { sym: 'chair1', x: 258, y: 128, sc: 0.37, r: -4, alt: true },
    { sym: 'house3', x: 338, y: 104, sc: 0.3, r: 19, alt: false },
    { sym: 'window1', x: 418, y: 122, sc: 0.31, r: -11, alt: true },
    { sym: 'key1', x: 72, y: 188, sc: 0.42, r: -28, alt: false },
    { sym: 'flat1', x: 152, y: 198, sc: 0.33, r: 4, alt: true },
    { sym: 'dresser1', x: 228, y: 176, sc: 0.35, r: -7, alt: false },
    { sym: 'doc2', x: 302, y: 198, sc: 0.36, r: 14, alt: true },
    { sym: 'lamp1', x: 378, y: 184, sc: 0.34, r: -16, alt: false },
    { sym: 'mirror1', x: 442, y: 208, sc: 0.32, r: 7, alt: true },
    { sym: 'couch2', x: 48, y: 252, sc: 0.36, r: -12, alt: false },
    { sym: 'ward1', x: 128, y: 268, sc: 0.33, r: 5, alt: true },
    { sym: 'house2', x: 218, y: 242, sc: 0.4, r: 22, alt: false },
    { sym: 'table1', x: 292, y: 262, sc: 0.35, r: -3, alt: true },
    { sym: 'bed1', x: 368, y: 248, sc: 0.38, r: -18, alt: false },
    { sym: 'shower2', x: 432, y: 276, sc: 0.3, r: 24, alt: true },
    { sym: 'door1', x: 88, y: 312, sc: 0.34, r: 9, alt: false },
    { sym: 'window1', x: 168, y: 328, sc: 0.42, r: -21, alt: true },
    { sym: 'key2', x: 252, y: 308, sc: 0.28, r: 44, alt: false },
    { sym: 'house1', x: 332, y: 318, sc: 0.34, r: -8, alt: true },
    { sym: 'chair1', x: 408, y: 332, sc: 0.36, r: 13, alt: false },
    { sym: 'doc1', x: 22, y: 382, sc: 0.33, r: 17, alt: true },
    { sym: 'flat1', x: 108, y: 396, sc: 0.31, r: -5, alt: false },
    { sym: 'lock1', x: 188, y: 372, sc: 0.36, r: 31, alt: true },
    { sym: 'dresser1', x: 268, y: 388, sc: 0.32, r: -13, alt: false },
    { sym: 'lamp1', x: 348, y: 368, sc: 0.4, r: 6, alt: true },
    { sym: 'mirror1', x: 422, y: 392, sc: 0.33, r: -19, alt: false },
    { sym: 'couch1', x: 472, y: 88, sc: 0.3, r: -25, alt: true },
    { sym: 'bed1', x: 488, y: 168, sc: 0.34, r: 15, alt: false },
    { sym: 'house3', x: 8, y: 72, sc: 0.35, r: 26, alt: true },
    { sym: 'table1', x: 488, y: 248, sc: 0.32, r: -7, alt: true },
    { sym: 'shower1', x: 12, y: 288, sc: 0.36, r: 11, alt: false },
    { sym: 'door2', x: 198, y: 52, sc: 0.29, r: -33, alt: true },
    { sym: 'ward1', x: 358, y: 148, sc: 0.34, r: 18, alt: false },
    { sym: 'flat2', x: 458, y: 348, sc: 0.37, r: -4, alt: true },
    { sym: 'key1', x: 138, y: 72, sc: 0.31, r: 52, alt: false },
    { sym: 'doc2', x: 278, y: 62, sc: 0.33, r: -15, alt: true },
    { sym: 'house2', x: 428, y: 168, sc: 0.35, r: -26, alt: false },
  ];

  const W = 520;
  const H = 440;

  const sym = (id: string, children: ReactNode) => (
    <symbol key={id} id={`${pid}-${id}`} viewBox={`0 0 ${VB} ${VB}`}>
      <g fill="none" stroke="currentColor" strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </g>
    </symbol>
  );

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <defs>
          {sym(
            'house1',
            <>
              <path d="M8 32 Q24 6 40 32" />
              <rect x="14" y="30" width="20" height="16" rx="2.5" />
              <path d="M22 46 L22 36 Q24 34 26 36 L26 46" />
              <rect x="17" y="34" width="4" height="3" rx="0.8" />
              <rect x="27" y="34" width="4" height="3" rx="0.8" />
            </>,
          )}
          {sym(
            'house2',
            <>
              <path d="M6 30 Q24 4 42 30" />
              <rect x="12" y="28" width="24" height="18" rx="3" />
              <rect x="20" y="34" width="8" height="12" rx="2" />
              <circle cx="16" cy="22" r="2.2" />
            </>,
          )}
          {sym(
            'house3',
            <>
              <path d="M10 30 L24 12 L38 30" />
              <rect x="14" y="28" width="20" height="16" rx="2" />
              <path d="M22 44 L22 34 h8 v10" />
            </>,
          )}
          {sym(
            'key1',
            <>
              <circle cx="16" cy="18" r="7" />
              <rect x="22" y="15.5" width="18" height="5" rx="2.5" />
              <rect x="32" y="18" width="2.8" height="10" rx="1.4" />
              <rect x="36" y="19.5" width="2.8" height="7" rx="1.4" />
            </>,
          )}
          {sym(
            'key2',
            <>
              <circle cx="14" cy="20" r="6" />
              <path d="M20 20 H34 Q36 20 36 22 V28 Q36 30 34 30 H32 Q30 30 30 28 V24 Q30 22 28 22 H26 Q24 22 24 24 V32 Q24 34 22 34 H20 Q18 34 18 32 V22 Q18 19 20 19" />
            </>,
          )}
          {sym(
            'doc1',
            <>
              <path d="M8 10 L8 40 Q8 42 10 42 H34 Q36 42 36 40 L36 18 Q36 17 35 16 L26 8 Q25 7 24 7 H10 Q8 7 8 9 Z" />
              <path d="M24 7 L24 16 Q24 18 26 18 H35 Q36 18 36 18" />
              <path d="M12 22 H32 M12 27 H28 M12 32 H24" strokeOpacity={0.85} />
            </>,
          )}
          {sym(
            'doc2',
            <>
              <rect x="8" y="8" width="28" height="32" rx="3" />
              <path d="M12 16 H32 M12 22 H28 M12 28 H24" strokeOpacity={0.8} />
            </>,
          )}
          {sym(
            'flat1',
            <>
              <rect x="6" y="6" width="28" height="36" rx="3" />
              <path d="M6 18 H34 M6 28 H34" strokeOpacity={0.75} />
              <rect x="10" y="10" width="6" height="5" rx="1" />
              <rect x="18" y="10" width="6" height="5" rx="1" />
              <rect x="26" y="10" width="6" height="5" rx="1" />
              <rect x="10" y="30" width="6" height="5" rx="1" />
              <rect x="18" y="30" width="6" height="5" rx="1" />
            </>,
          )}
          {sym(
            'flat2',
            <>
              <rect x="8" y="10" width="32" height="30" rx="3" />
              <path d="M8 22 H40 M8 32 H40" strokeOpacity={0.7} />
              <rect x="12" y="14" width="5" height="4" rx="1" />
              <rect x="19" y="14" width="5" height="4" rx="1" />
              <rect x="26" y="14" width="5" height="4" rx="1" />
              <rect x="33" y="14" width="5" height="4" rx="1" />
            </>,
          )}
          {sym(
            'lock1',
            <>
              <path d="M18 22 V16 Q18 8 24 8 Q30 8 30 16 V22" />
              <rect x="12" y="22" width="24" height="18" rx="3" />
              <circle cx="24" cy="31" r="3" />
            </>,
          )}
          {sym(
            'door1',
            <>
              <rect x="8" y="6" width="28" height="36" rx="3" />
              <rect x="12" y="10" width="20" height="28" rx="2.5" />
              <circle cx="28" cy="24" r="2" />
            </>,
          )}
          {sym(
            'door2',
            <>
              <rect x="6" y="4" width="32" height="38" rx="3" />
              <path d="M22 8 V38" strokeOpacity={0.45} />
              <rect x="8" y="10" width="12" height="28" rx="2" />
              <rect x="22" y="10" width="12" height="28" rx="2" />
              <circle cx="17" cy="24" r="1.6" />
              <circle cx="29" cy="24" r="1.6" />
            </>,
          )}
          {sym(
            'couch1',
            <>
              <rect x="4" y="22" width="36" height="10" rx="3" />
              <rect x="4" y="14" width="36" height="10" rx="3" />
              <rect x="4" y="18" width="6" height="14" rx="2" />
              <rect x="34" y="18" width="6" height="14" rx="2" />
            </>,
          )}
          {sym(
            'couch2',
            <>
              <rect x="6" y="20" width="32" height="8" rx="2.5" />
              <rect x="6" y="12" width="32" height="10" rx="2.5" />
              <rect x="6" y="16" width="5" height="12" rx="2" />
              <rect x="33" y="16" width="5" height="12" rx="2" />
              <path d="M14 24 H30" strokeOpacity={0.4} />
            </>,
          )}
          {sym(
            'bed1',
            <>
              <rect x="6" y="10" width="5" height="26" rx="2" />
              <rect x="11" y="22" width="26" height="14" rx="3" />
              <rect x="14" y="16" width="8" height="8" rx="2" />
              <rect x="26" y="16" width="8" height="8" rx="2" />
            </>,
          )}
          {sym(
            'bed2',
            <>
              <rect x="8" y="12" width="28" height="16" rx="3" />
              <rect x="10" y="8" width="24" height="8" rx="2" />
              <rect x="12" y="18" width="20" height="4" rx="1" strokeOpacity={0.5} />
            </>,
          )}
          {sym(
            'shower1',
            <>
              <path d="M10 12 Q10 6 18 6 H28 Q36 6 36 12" />
              <path d="M24 12 V26" />
              <path d="M18 20 L20 24 M24 18 L26 24 M30 20 L32 24" strokeOpacity={0.75} />
              <path d="M12 30 Q24 26 36 30" strokeOpacity={0.55} />
            </>,
          )}
          {sym(
            'shower2',
            <>
              <path d="M8 10 Q24 4 40 10" />
              <path d="M24 10 V28" />
              <path d="M10 32 Q24 28 38 32" strokeOpacity={0.5} />
            </>,
          )}
          {sym(
            'chair1',
            <>
              <rect x="16" y="10" width="16" height="5" rx="2" />
              <rect x="18" y="14" width="12" height="14" rx="2" />
              <rect x="10" y="16" width="5" height="16" rx="2" />
              <rect x="18" y="28" width="4" height="6" rx="1" />
              <rect x="26" y="28" width="4" height="6" rx="1" />
            </>,
          )}
          {sym(
            'dresser1',
            <>
              <rect x="8" y="6" width="28" height="34" rx="3" />
              <path d="M8 16 H36 M8 26 H36" strokeOpacity={0.55} />
              <rect x="12" y="9" width="20" height="5" rx="1.5" strokeOpacity={0.7} />
              <rect x="12" y="18" width="20" height="5" rx="1.5" strokeOpacity={0.7} />
              <rect x="12" y="27" width="20" height="5" rx="1.5" strokeOpacity={0.7} />
            </>,
          )}
          {sym(
            'window1',
            <>
              <rect x="6" y="6" width="28" height="28" rx="3" />
              <path d="M20 6 V34 M6 20 H34" strokeOpacity={0.55} />
              <circle cx="13" cy="13" r="3" />
              <circle cx="27" cy="13" r="3" />
            </>,
          )}
          {sym(
            'lamp1',
            <>
              <path d="M24 36 V14" />
              <path d="M14 14 Q24 4 34 14" />
              <ellipse cx="24" cy="10" rx="12" ry="5" />
              <ellipse cx="24" cy="38" rx="10" ry="3" />
            </>,
          )}
          {sym(
            'mirror1',
            <>
              <rect x="8" y="4" width="26" height="38" rx="3" />
              <rect x="11" y="7" width="20" height="30" rx="2" strokeOpacity={0.55} />
              <path d="M20 12 Q24 20 20 28 Q16 20 20 12" strokeOpacity={0.35} />
            </>,
          )}
          {sym(
            'ward1',
            <>
              <rect x="4" y="4" width="34" height="38" rx="3" />
              <path d="M21 4 V42" strokeOpacity={0.45} />
              <circle cx="14" cy="22" r="1.8" strokeOpacity={0.5} />
              <circle cx="28" cy="22" r="1.8" strokeOpacity={0.5} />
            </>,
          )}
          {sym(
            'table1',
            <>
              <rect x="4" y="8" width="32" height="6" rx="2" />
              <rect x="14" y="14" width="4" height="22" rx="1.5" />
              <rect x="22" y="14" width="4" height="22" rx="1.5" />
            </>,
          )}

          <pattern id={pid} width={W} height={H} patternUnits="userSpaceOnUse">
            {placements.map((p, i) => (
              <g
                key={`${p.sym}-${i}`}
                style={{ color: p.alt ? strokeB : strokeA }}
                transform={`translate(${p.x} ${p.y}) rotate(${p.r}) scale(${renderScale(p.sc)})`}
              >
                <use href={`#${pid}-${p.sym}`} x={-VB / 2} y={-VB / 2} width={VB} height={VB} />
              </g>
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${pid})`} />
      </svg>
    </div>
  );
}
