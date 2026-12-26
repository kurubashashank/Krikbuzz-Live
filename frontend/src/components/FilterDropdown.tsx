import { useState, useRef, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';

interface FilterDropdownProps<T extends string> {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  accent?: 'green' | 'sky';
}

export function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  accent = 'green',
}: FilterDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleClickOutside(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, []);

  const selectedLabel = options.find((o) => o.value === value)?.label || value;
  const activeBadge =
    accent === 'sky' ? 'text-sky-400' : 'text-electric-400';

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-xl bg-navy-900/90 hover:bg-navy-800 border border-white/10 hover:border-white/25 px-3.5 py-2 text-xs font-semibold text-white transition"
      >
        <span className="text-slate-400 uppercase tracking-wider text-[10px] font-bold">
          {label}:
        </span>
        <span className={`font-bold ${activeBadge}`}>{selectedLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-48 z-[100] bg-navy-950/95 backdrop-blur-xl rounded-xl p-1.5 shadow-2xl border border-white/15 space-y-0.5">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full text-left rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? accent === 'sky'
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-electric-500/20 text-electric-400'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
