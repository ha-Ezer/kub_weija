import type { ReactNode } from 'react';

export function Card({
  children,
  className = '',
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 shadow-inner shadow-black/20 backdrop-blur-sm ${className}`}
    >
      {children}
    </div>
  );
}
