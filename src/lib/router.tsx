import { useEffect, useState } from 'react';

export interface AppLocation {
  pathname: string;
  search: string;
  hash: string;
}

/**
 * Base path the app is deployed under (from Vite's `base`).
 * "/" for self-hosting at the domain root, "/chess-academy/" on GitHub Pages project sites.
 */
const BASE = import.meta.env.BASE_URL || '/';
const BASE_NO_SLASH = BASE.replace(/\/+$/, '');

/** Turn an app-relative path ("/learn") into a deployable URL ("/chess-academy/learn"). */
export function withBase(to: string): string {
  if (!BASE_NO_SLASH) return to;
  if (to === '/') return `${BASE_NO_SLASH}/`;
  if (to.startsWith('/') && !to.startsWith(`${BASE_NO_SLASH}/`) && to !== BASE_NO_SLASH) {
    return `${BASE_NO_SLASH}${to}`;
  }
  return to;
}

/** Turn the browser pathname ("/chess-academy/learn") into an app-relative path ("/learn"). */
export function stripBase(pathname: string): string {
  if (!BASE_NO_SLASH) return pathname || '/';
  if (pathname === BASE_NO_SLASH || pathname === `${BASE_NO_SLASH}/`) return '/';
  if (pathname.startsWith(`${BASE_NO_SLASH}/`)) {
    return pathname.slice(BASE_NO_SLASH.length) || '/';
  }
  return pathname || '/';
}

function readLocation(): AppLocation {
  return {
    pathname: stripBase(window.location.pathname),
    search: window.location.search,
    hash: window.location.hash,
  };
}

export function navigate(to: string, opts: { replace?: boolean; keepScroll?: boolean } = {}) {
  const target = withBase(to);
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (target !== current) {
    if (opts.replace) window.history.replaceState({}, '', target);
    else window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  if (!opts.keepScroll) window.scrollTo({ top: 0, behavior: 'auto' });
}

export function useLocation(): AppLocation {
  const [loc, setLoc] = useState<AppLocation>(readLocation);
  useEffect(() => {
    const onChange = () => setLoc(readLocation());
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  }, []);
  return loc;
}

/** Intercept clicks on internal links so the SPA handles them. */
export function handleLinkClick(e: React.MouseEvent<HTMLAnchorElement>, to: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (to.startsWith('http')) return;
  e.preventDefault();
  navigate(to);
}
