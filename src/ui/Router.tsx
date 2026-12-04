import { useState, useEffect, useLayoutEffect, useRef } from 'preact/hooks';

export type Route =
  | { page: 'home' }
  | { page: 'weapon'; slug: string }
  | { page: 'buffs' }
  | { page: 'buff'; slug: string }
  | { page: 'spells' }
  | { page: 'spell'; slug: string }
  | { page: 'rings' }
  | { page: 'ring'; slug: string }
  | { page: 'info'; section?: string }
  | { page: 'build'; code?: string; equip?: string }
  /** Not linked from the site yet. */
  | { page: 'save' }
  /** Not linked from the site: reached only by typing #/stats. */
  | { page: 'stats' };

function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (!path || path === '/') return { page: 'home' };

  const parts = path.split('/');
  if (parts[0] === 'weapon' && parts[1]) return { page: 'weapon', slug: parts[1] };
  if (parts[0] === 'buffs' && !parts[1]) return { page: 'buffs' };
  if (parts[0] === 'buff' && parts[1]) return { page: 'buff', slug: parts[1] };
  if (parts[0] === 'spells' && !parts[1]) return { page: 'spells' };
  if (parts[0] === 'spell' && parts[1]) return { page: 'spell', slug: parts[1] };
  if (parts[0] === 'rings' && !parts[1]) return { page: 'rings' };
  if (parts[0] === 'ring' && parts[1]) return { page: 'ring', slug: parts[1] };
  if (parts[0] === 'info') return { page: 'info', section: parts[1] || undefined };
  // old links, from before the info pages were merged
  if (parts[0] === 'credits') return { page: 'info', section: 'credits' };
  if (parts[0] === 'dps-info') return { page: 'info', section: 'dps' };
  if (parts[0] === 'defense-info') return { page: 'info', section: 'defense' };
  if (parts[0] === 'save') return { page: 'save' };
  if (parts[0] === 'stats') return { page: 'stats' };
  if (parts[0] === 'build' && parts[1] === 'equip') return { page: 'build', equip: parts[2] };
  if (parts[0] === 'build') return { page: 'build', code: parts[1] || undefined };

  return { page: 'home' };
}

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

  // Weapon list: back where you left it. Info: at the linked section. Every other page: from the top.
  useLayoutEffect(() => {
    const section = route.page === 'info' && route.section ? document.getElementById(route.section) : null;
    if (section) section.scrollIntoView();
    else window.scrollTo(0, route.page === 'home' ? homeScrollY : 0);
  }, [route]);

  return route;
}

export function navigate(path: string) {
  window.location.hash = '#/' + path;
}
