import { useState, useEffect, useLayoutEffect, useRef } from 'preact/hooks';

export type Route =
  | { page: 'home' }
  | { page: 'weapon'; slug: string }
  | { page: 'buffs' }
  | { page: 'buff'; slug: string }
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
  if (parts[0] === 'buffs' && !parts[1]) return { page: 'buffs' };
  if (parts[0] === 'buff' && parts[1]) return { page: 'buff', slug: parts[1] };
  if (RINGS_ENABLED && parts[0] === 'rings' && !parts[1]) return { page: 'rings' };
  if (RINGS_ENABLED && parts[0] === 'ring' && parts[1]) return { page: 'ring', slug: parts[1] };
  if (parts[0] === 'credits') return { page: 'credits' };
  if (parts[0] === 'dps-info') return { page: 'dps-info' };

  return { page: 'home' };
}

/** Scroll position of the weapon list, kept while other pages are open. */
let homeScrollY = 0;

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  const routeRef = useRef(route);
  routeRef.current = route;

  useEffect(() => {
    // The browser would restore per-history-entry positions itself and fight ours.
    history.scrollRestoration = 'manual';
    const onHash = () => {
      // The old page is still rendered here, so scrollY is still its position.
      if (routeRef.current.page === 'home') homeScrollY = window.scrollY;
      setRoute(parseHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Weapon list: back where you left it. Every other page: from the top.
  useLayoutEffect(() => {
    window.scrollTo(0, route.page === 'home' ? homeScrollY : 0);
  }, [route]);

  return route;
}

export function navigate(path: string) {
  window.location.hash = '#/' + path;
}
