import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';

interface Props<T extends string | number> {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  /** choices side by side, so a long list fits on the screen at once */
  columns?: number;
  /** ties it to a <label htmlFor> */
  id?: string;
  label?: string;
  className?: string;
}

/**
 * Dropdown in the app's own look (the Windows one is a long thin list that runs off small screens).
 * Keyboard: Enter / Space / Down opens, arrows move, a letter jumps, Enter picks, Esc closes.
 */
export default function Picker<T extends string | number>({ value, options, onChange, columns = 1, id, label, className = '' }: Props<T>) {
  const auto = useId();
  const listId = `${auto}-list`;
  const anchor = `--pick${auto.replace(/[^a-zA-Z0-9]/g, '')}`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const pop = useRef<HTMLDivElement>(null);
  const selected = options.findIndex((o) => o.value === value);

  // top layer: never cut off by a scrolling form or table
  useEffect(() => { if (open) pop.current?.showPopover(); }, [open]);
  useEffect(() => { if (open) pop.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }); }, [open, active]);

  const show = () => { setActive(Math.max(selected, 0)); setOpen(true); };
  const pick = (i: number) => { onChange(options[i].value); setOpen(false); };

  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); }
      return; // Enter / Space click the button by themselves
    }
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[e.key];
    if (step) {
      e.preventDefault();
      const to = active + step;
      if (to >= 0 && to < options.length) setActive(to);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); e.stopPropagation();
      pick(active);
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); // close only the list, not the form behind it
      setOpen(false);
    } else if (e.key.length === 1) {
      const starts = (i: number) => options[i].label.toLowerCase().startsWith(e.key.toLowerCase());
      const next = options.map((_, i) => (active + 1 + i) % options.length).find(starts);
      if (next !== undefined) setActive(next);
    }
  };

  return (
    <>
      <button type="button" id={id} className={`select pick ${className}`} style={{ anchorName: anchor }}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={label}
        aria-activedescendant={open ? `${auto}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())} onBlur={() => setOpen(false)} onKeyDown={onKey}>
        <span>{options[selected]?.label}</span><ChevronDown size={18} />
      </button>
      {open && (
        <div ref={pop} popover="manual" id={listId} role="listbox" className="pick-list"
          style={{ positionAnchor: anchor, gridTemplateColumns: `repeat(${columns}, minmax(max-content, 1fr))` }}
          onMouseDown={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            <div key={o.value} id={`${auto}-${i}`} role="option" aria-selected={i === selected}
              className={`pick-opt${i === active ? ' active' : ''}${i === selected ? ' on' : ''}`}
              onMouseEnter={() => setActive(i)} onClick={() => pick(i)}>
              {o.label}{i === selected && <Check size={16} strokeWidth={2.6} />}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
