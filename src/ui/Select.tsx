import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { filterOptions, moveIndex } from './selectNav';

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
 * Themed dropdown with search (button + listbox). Not a native select: browsers
 * like Firefox draw native lists themselves, up to the full window height.
 * Open, a search box covers the button, holding the current choice selected:
 * typing replaces it, and the list shows only labels with every typed word.
 * Arrows and Page keys move, Enter picks, Escape closes. With only one
 * possible choice it is plain text: nothing to pick.
 */
export function Select({ label, value, options, onChange, placeholder, disabled, title }: SelectProps) {
  const groups: SelectGroup[] = isGroups(options) ? options : [{ group: '', options }];
  const items = [...(placeholder != null ? [{ value: '', label: placeholder, group: '' }] : []), ...groups.flatMap((g) => g.options.map((o) => ({ ...o, group: g.group })))];
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<{ up: boolean; right: boolean; max: number } | null>(null);
  const [active, setActive] = useState(0);
  /** null until the user types: the box then shows the current choice and the whole list. */
  const [query, setQuery] = useState<string | null>(null);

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
  }, [open, active, query]);
  // focus the search box on open; with a typed first letter the caret goes after it
  useEffect(() => {
    const el = search.current;
    if (!open || !el) return;
    el.focus();
    if (query == null) el.select();
  }, [!!open]);

  if (placeholder == null && items.length === 1) {
    return (
      <span class="select-static">
        <span class="sr-only">{label}: </span>
        {items[0].label}
      </span>
    );
  }

  const current = items.findIndex((o) => o.value === value);
  // a search hides the empty choice; delete the text to get it back
  const shown = query ? filterOptions(items.map((o) => o.label), query).filter((i) => items[i].value !== '') : items.map((_, i) => i);
  const show = (typed: string | null = null) => {
    if (items.length === 0) return; // slot without data yet: nothing to pick
    const r = btn.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - GAP - EDGE;
    const above = r.top - GAP - EDGE;
    const up = below < Math.min(LIST_MAX, 240) && above > below;
    // a list wider than its box grows to the left when it would pass the window's right edge
    const right = r.left + LIST_W > document.documentElement.clientWidth - EDGE;
    setOpen({ up, right, max: Math.min(LIST_MAX, up ? above : below) });
    setQuery(typed);
    setActive(typed ? 0 : Math.max(0, current));
  };
  const close = () => {
    setOpen(null);
    btn.current?.focus();
  };
  const choose = (i: number) => {
    close();
    if (items[i].value !== value) onChange(items[i].value);
  };

  // closed: the button opens the list; a letter opens it with that letter typed
  const onButtonKey = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      show();
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      show(e.key);
    }
  };
  const onSearchKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return setOpen(null);
    if (e.key === 'Escape') {
      e.preventDefault();
      return close();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      return shown.length ? choose(shown[active] ?? shown[0]) : undefined;
    }
    // Home/End stay with the text box
    const next = e.key === 'Home' || e.key === 'End' ? null : moveIndex(shown.length, active, e.key);
    if (next != null) {
      e.preventDefault();
      setActive(next);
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
        onKeyDown={onButtonKey}
      >
        {current >= 0 ? items[current].label : ''}
      </button>
      {open && (
        <input
          ref={search}
          class="select select-search"
          type="text"
          role="combobox"
          aria-label={`Search ${label}`}
          aria-expanded="true"
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={shown.length ? `${id}-${shown[active]}` : undefined}
          autocomplete="off"
          spellcheck={false}
          value={query ?? (current >= 0 ? items[current].label : '')}
          onInput={(e) => {
            setQuery((e.target as HTMLInputElement).value);
            setActive(0);
          }}
          onKeyDown={onSearchKey}
        />
      )}
      {open && (
        <ul ref={list} id={id} role="listbox" aria-label={label} class={`select-list${open.up ? ' up' : ''}${open.right ? ' right' : ''}`} style={{ maxHeight: `${open.max}px` }}>
          {shown.length === 0 && <li class="select-none" role="presentation">No matches</li>}
          {shown.flatMap((i, k) => {
            const o = items[i];
            const head = o.group && o.group !== lastGroup ? [<li key={`g-${o.group}`} class="select-group" role="presentation">{o.group}</li>] : [];
            lastGroup = o.group;
            return [
              ...head,
              <li
                key={o.value}
                id={`${id}-${i}`}
                data-i={k}
                role="option"
                aria-selected={i === current}
                class={`${k === active ? 'active' : ''}${i === current ? ' current' : ''}`}
                onMouseMove={() => k !== active && setActive(k)}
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
