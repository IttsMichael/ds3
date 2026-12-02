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

export function filterOptions(labels: string[], query: string): number[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return labels.flatMap((l, i) => (words.every((w) => l.toLowerCase().includes(w)) ? [i] : []));
}
