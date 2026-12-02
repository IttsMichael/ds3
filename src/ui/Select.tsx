import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { findTypeahead, moveIndex } from './selectNav';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectGroup {
  group: string;
  options: SelectOption[];
}

interface SelectProps {
  /** Accessible name. */
  label: string;
  value: string;
  options: SelectOption[] | SelectGroup[];
  onChange: (value: string) => void;
  /** Adds an empty choice with this text (value ""); the empty state looks quieter. */
  placeholder?: string;
  disabled?: boolean;
  title?: string;
}

const isGroups = (o: SelectOption[] | SelectGroup[]): o is SelectGroup[] => o.length > 0 && 'group' in o[0];

/** Most the open list is allowed to be, its widest, the space it keeps from the window edges and its gap to the box. */
const LIST_MAX = 420;
const LIST_W = 360;
const EDGE = 16;
const GAP = 4;

/**
 * Themed dropdown (button + listbox). Not a native select: browsers like
 * Firefox draw native lists themselves, up to the full window height. Keeps
 * the keyboard behaviour of a select: arrows, Home/End, Page keys, type-ahead,
 * Enter/Space to pick, Escape to close. With only one possible choice it is
 * plain text: nothing to pick.
 */
export function Select({ label, value, options, onChange, placeholder, disabled, title }: SelectProps) {
  const groups: SelectGroup[] = isGroups(options) ? options : [{ group: '', options }];
  const items = [...(placeholder != null ? [{ value: '', label: placeholder, group: '' }] : []), ...groups.flatMap((g) => g.options.map((o) => ({ ...o, group: g.group })))];
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState<{ up: boolean; right: boolean; max: number } | null>(null);
  const [active, setActive] = useState(0);
  const typed = useRef({ text: '', at: 0 });

  // close on a click outside
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!btn.current?.parentElement?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  // keep the active option in view
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  if (placeholder == null && items.length === 1) {
    return (
      <span class="select-static">
        <span class="sr-only">{label}: </span>
        {items[0].label}
      </span>
    );
  }

  const current = items.findIndex((o) => o.value === value);
  const show = () => {
    if (items.length === 0) return; // slot without data yet: nothing to pick
    const r = btn.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - GAP - EDGE;
    const above = r.top - GAP - EDGE;
    const up = below < Math.min(LIST_MAX, 240) && above > below;
    // a list wider than its box grows to the left when it would pass the window's right edge
    const right = r.left + LIST_W > document.documentElement.clientWidth - EDGE;
    setOpen({ up, right, max: Math.min(LIST_MAX, up ? above : below) });
    setActive(Math.max(0, current));
  };
  const choose = (i: number) => {
    setOpen(null);
    btn.current?.focus();
    if (items[i].value !== value) onChange(items[i].value);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return setOpen(null);
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      return setOpen(null);
    }
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      return choose(active);
    }
    const next = moveIndex(items.length, active, e.key);
    if (next != null) {
      e.preventDefault();
      return setActive(next);
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = typed.current;
      t.text = e.timeStamp - t.at < 600 ? t.text + e.key : e.key;
      t.at = e.timeStamp;
      const i = findTypeahead(items.map((o) => o.label), active, t.text);
      if (i >= 0) setActive(i);
    }
  };

  let lastGroup = '';
  return (
    <div class="select-wrap">
      <button
        ref={btn}
        type="button"
        class={value === '' ? 'select is-empty' : 'select'}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={!!open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        title={title}
        onClick={() => (open ? setOpen(null) : show())}
        onKeyDown={onKey}
      >
        {current >= 0 ? items[current].label : ''}
      </button>
      {open && (
        <ul ref={list} id={id} role="listbox" aria-label={label} class={`select-list${open.up ? ' up' : ''}${open.right ? ' right' : ''}`} style={{ maxHeight: `${open.max}px` }}>
          {items.flatMap((o, i) => {
            const head = o.group && o.group !== lastGroup ? [<li key={`g-${o.group}`} class="select-group" role="presentation">{o.group}</li>] : [];
            lastGroup = o.group;
            return [
              ...head,
              <li
                key={o.value}
                id={`${id}-${i}`}
                data-i={i}
                role="option"
                aria-selected={i === current}
                class={`${i === active ? 'active' : ''}${i === current ? ' current' : ''}`}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => choose(i)}
              >
                {o.label || '\u00a0'}
              </li>,
            ];
          })}
        </ul>
      )}
    </div>
  );
}
