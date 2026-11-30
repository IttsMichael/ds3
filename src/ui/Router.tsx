import { useState, useEffect } from 'preact/hooks';

export type Route =
  | { page: 'home' }
  | { page: 'weapon'; slug: string }
  | { page: 'rings' }
  | { page: 'ring'; slug: string }
  | { page: 'credits' }
  | { page: 'dps-info' };

/** Rings pages are hidden for now (code kept): their routes fall back to the weapon list. */
const RINGS_ENABLED = false;

function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (!path || path === '/') return { page: 'home' };

  const parts = path.split('/');
  if (parts[0] === 'weapon' && parts[1]) return { page: 'weapon', slug: parts[1] };
  if (RINGS_ENABLED && parts[0] === 'rings' && !parts[1]) return { page: 'rings' };
  if (RINGS_ENABLED && parts[0] === 'ring' && parts[1]) return { page: 'ring', slug: parts[1] };
  if (parts[0] === 'credits') return { page: 'credits' };
  if (parts[0] === 'dps-info') return { page: 'dps-info' };

  return { page: 'home' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return route;
}

export function navigate(path: string) {
  window.location.hash = '#/' + path;
}
