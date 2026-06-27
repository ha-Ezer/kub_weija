import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = {
  value: string;
  onChange: (next: string) => void;
  options: SelectOption[];
  placeholder?: string;
  /** Shown on the trigger when `options` is empty */
  emptyLabel?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
};

type MenuPos = { top: number; left: number; width: number; maxHeight: number };

function menuMaxHeight(top: number): number {
  return Math.max(140, window.innerHeight - top - 12);
}

function nextEnabledIndex(options: SelectOption[], from: number, dir: 1 | -1): number {
  const n = options.length;
  if (!n) return 0;
  for (let step = 1; step <= n; step++) {
    const i = ((from + dir * step) % n + n) % n;
    if (!options[i]?.disabled) return i;
  }
  return from;
}

export function Select({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  emptyLabel = 'No options',
  disabled = false,
  className = '',
  triggerClassName = '',
  id: idProp,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}: SelectProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const listboxId = `${id}-listbox`;

  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [menuPos, setMenuPos] = useState<MenuPos | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const empty = options.length === 0;
  const selected = options.find((o) => o.value === value && !o.disabled);
  const triggerLabel = empty ? emptyLabel : selected?.label ?? placeholder;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const top = rect.bottom + 4;
    setMenuPos({
      top,
      left: rect.left,
      width: rect.width,
      maxHeight: menuMaxHeight(top),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, options, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const on = () => updatePosition();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (!open || empty) return;
    const i = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlight(i >= 0 ? i : nextEnabledIndex(options, 0, 1));
  }, [open, empty, value, options]);

  useEffect(() => {
    if (!open || empty) return;
    const idRaf = requestAnimationFrame(() => menuRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(idRaf);
  }, [open, empty]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function selectIndex(index: number) {
    const opt = options[index];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onTriggerKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || empty) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHighlight((h) => nextEnabledIndex(options, h, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (!open) {
        e.preventDefault();
        setOpen(true);
      }
    }
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => nextEnabledIndex(options, h, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => nextEnabledIndex(options, h, -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      selectIndex(highlight);
    }
  }

  const menu =
    open && menuPos && !empty
      ? createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label="Options"
            tabIndex={-1}
            onKeyDown={onMenuKeyDown}
            className="fixed z-[300] overflow-y-auto rounded-xl border border-slate-700/80 bg-slate-900 py-1 shadow-2xl shadow-black/50 outline-none ring-1 ring-slate-800/80"
            style={{
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              maxHeight: menuPos.maxHeight,
            }}
          >
            {options.map((opt, i) => {
              const isSelected = opt.value === value;
              const isHi = i === highlight;
              return (
                <button
                  key={`${opt.value}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected ? 'true' : 'false'}
                  disabled={opt.disabled}
                  className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    isHi ? 'bg-slate-800/90 text-white' : 'text-slate-200 hover:bg-slate-800/60'
                  }`}
                  onMouseEnter={() => !opt.disabled && setHighlight(i)}
                  onClick={() => selectIndex(i)}
                >
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  {isSelected ? <Check className="h-4 w-4 shrink-0 text-cyan-400" strokeWidth={2.5} aria-hidden /> : null}
                </button>
              );
            })}
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={className}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled || empty}
        aria-haspopup="listbox"
        aria-expanded={open ? 'true' : 'false'}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        onClick={() => !disabled && !empty && setOpen((o) => !o)}
        onKeyDown={onTriggerKeyDown}
        className={`flex w-full min-w-[10rem] items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-left text-sm text-slate-100 shadow-sm outline-none transition hover:border-slate-600/90 focus:ring-2 focus:ring-cyan-500/30 disabled:cursor-not-allowed disabled:opacity-50 ${triggerClassName}`}
      >
        <span className="truncate font-normal">{triggerLabel}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {menu}
    </div>
  );
}
