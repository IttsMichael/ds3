/** Keyboard movement in a dropdown list of `count` options; null for keys it does not handle. */
export function moveIndex(count: number, index: number, key: string): number | null {
  const last = count - 1;
  switch (key) {
    case 'ArrowDown': return Math.min(last, index + 1);
    case 'ArrowUp': return Math.max(0, index - 1);
    case 'Home': return 0;
    case 'End': return last;
    case 'PageDown': return Math.min(last, index + 10);
    case 'PageUp': return Math.max(0, index - 10);
    default: return null;
  }
}

/** Type-ahead: first label starting with `query` after `index` (wrapping), else -1. */
export function findTypeahead(labels: string[], index: number, query: string): number {
  const q = query.toLowerCase();
  // a repeated single letter cycles through the matches; a longer query may stay on the current one
  const from = q.length > 1 ? index : index + 1;
  for (let k = 0; k < labels.length; k++) {
    const i = (from + k + labels.length) % labels.length;
    if (labels[i].toLowerCase().startsWith(q)) return i;
  }
  return -1;
}
