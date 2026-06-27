import { useId, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string };

export function Field({ label, id, className = '', type, ...rest }: Props) {
  const uid = useId();
  const fid = id ?? (typeof rest.name === 'string' ? rest.name : undefined) ?? uid;
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (showPassword ? 'text' : 'password') : type;

  const inputClassName = `w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 placeholder:text-slate-600 focus:border-cyan-500/50 focus:ring-2${isPassword ? ' pr-10' : ''} ${className}`;

  return (
    <div className="block space-y-1.5">
      <label htmlFor={fid} className="block">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</span>
      </label>
      {isPassword ? (
        <div className="relative">
          <input id={fid} className={inputClassName} type={inputType} {...rest} />
          <button
            type="button"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-800/80 hover:text-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/50"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword((v) => !v)}
          >
            {showPassword ? <EyeOff className="h-4 w-4 shrink-0" aria-hidden /> : <Eye className="h-4 w-4 shrink-0" aria-hidden />}
          </button>
        </div>
      ) : (
        <input id={fid} className={inputClassName} type={inputType} {...rest} />
      )}
    </div>
  );
}
