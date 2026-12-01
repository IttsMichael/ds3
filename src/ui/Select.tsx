import { h } from 'preact';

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
}

const isGroups = (o: SelectOption[] | SelectGroup[]): o is SelectGroup[] => o.length > 0 && 'group' in o[0];

/**
 * Themed native select (keeps keyboard and screen reader behaviour). With only
 * one possible choice it is plain text: nothing to pick.
 */
export function Select({ label, value, options, onChange, placeholder }: SelectProps) {
  const flat = isGroups(options) ? options.flatMap((g) => g.options) : options;
  if (placeholder == null && flat.length === 1) {
    return (
      <span class="select-static">
        <span class="sr-only">{label}: </span>
        {flat[0].label}
      </span>
    );
  }
  const opt = (o: SelectOption) => <option key={o.value} value={o.value}>{o.label}</option>;
  return (
    <select
      class={value === '' ? 'select is-empty' : 'select'}
      aria-label={label}
      value={value}
      onChange={(e) => onChange((e.target as HTMLSelectElement).value)}
    >
      {/* customizable select (Chromium 135+): the closed box's own element, so its text can end with an ellipsis; ignored elsewhere */}
      <button type="button">{h('selectedcontent', null)}</button>
      {placeholder != null && <option value="">{placeholder}</option>}
      {isGroups(options) ? options.map((g) => <optgroup key={g.group} label={g.group}>{g.options.map(opt)}</optgroup>) : options.map(opt)}
    </select>
  );
}
