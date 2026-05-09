import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

type Toast = { id: number; message: string; tone: 'success' | 'error' | 'info' };

const ToastCtx = createContext<{
  push: (message: string, tone?: Toast['tone']) => void;
} | null>(null);

let nid = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);

  const push = useCallback((message: string, tone: Toast['tone'] = 'info') => {
    const id = ++nid;
    setItems((s) => [...s, { id, message, tone }]);
    window.setTimeout(() => {
      setItems((s) => s.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[300] flex max-w-sm flex-col gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            className={
              'pointer-events-auto rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur-md ' +
              (t.tone === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-50'
                : t.tone === 'error'
                  ? 'border-rose-500/40 bg-rose-950/90 text-rose-50'
                  : 'border-slate-600/50 bg-slate-900/95 text-slate-100')
            }
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const v = useContext(ToastCtx);
  if (!v) throw new Error('useToast outside ToastProvider');
  return v;
}
