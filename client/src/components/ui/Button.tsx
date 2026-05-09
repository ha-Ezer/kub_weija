import type { ButtonHTMLAttributes, ReactNode } from 'react';

const variants = {
  primary:
    'bg-gradient-to-r from-cyan-500 to-indigo-500 text-slate-950 font-semibold shadow-lg shadow-cyan-500/15 hover:brightness-110 active:scale-[0.99]',
  secondary:
    'border border-slate-600/80 bg-slate-900/60 text-slate-100 hover:bg-slate-800/80 active:scale-[0.99]',
  ghost: 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
  danger: 'bg-rose-600 text-white hover:bg-rose-500 active:scale-[0.99]',
} as const;

type Variant = keyof typeof variants;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  children: ReactNode;
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-45 ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
