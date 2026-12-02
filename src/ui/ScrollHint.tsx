import { useEffect, useState } from 'preact/hooks';

const END_MARGIN = 120;

export function ScrollHint() {
  const [more, setMore] = useState(false);

  useEffect(() => {
    const check = () => {
      const doc = document.documentElement;
      setMore(doc.scrollHeight - (window.scrollY + window.innerHeight) > END_MARGIN);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    // content height changes without scrolling (route change, rows added while scrolling)
    const observer = new ResizeObserver(check);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      observer.disconnect();
    };
  }, []);

  if (!more) return null;
  return (
    <button
      type="button"
      class="scroll-hint"
      onClick={() => window.scrollBy({ top: window.innerHeight * 0.8, behavior: 'smooth' })}
    >
      More below ↓
    </button>
  );
}
