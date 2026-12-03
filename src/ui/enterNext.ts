/** Enter in a number field: move to the next field of its group (the move blurs, which commits the value). */
export function enterNext(e: KeyboardEvent) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const input = e.target as HTMLInputElement;
  const fields = [...(input.closest('.fields, table')?.querySelectorAll<HTMLElement>('input:not([disabled]), select') ?? [])];
  const next = fields[fields.indexOf(input) + 1];
  if (!next) return input.blur();
  next.focus();
  if (next instanceof HTMLInputElement) next.select();
}
