const STORAGE_KEY = 'mentorlink-route-history';
const AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/dashboard',
]);

function readStack() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStack(stack) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stack));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function getHistoryIndex() {
  if (typeof window === 'undefined') return 0;
  return typeof window.history.state?.idx === 'number' ? window.history.state.idx : 0;
}

export function recordRouteVisit(pathname, search = '') {
  if (typeof window === 'undefined') return;
  const idx = getHistoryIndex();
  const stack = readStack();

  // Prune any forward entries beyond the current idx if user pushed after navigating back
  const nextStack = {};
  for (const [key, value] of Object.entries(stack)) {
    const num = Number(key);
    if (Number.isFinite(num) && num <= idx) {
      nextStack[key] = value;
    }
  }
  nextStack[String(idx)] = {
    pathname,
    search,
    recordedAt: Date.now(),
  };

  writeStack(nextStack);
}

export function clearRouteHistory() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isProtectedPathname(pathname) {
  return (
    pathname.startsWith('/mentor') ||
    pathname.startsWith('/student') ||
    pathname.startsWith('/sessions') ||
    pathname.startsWith('/join') ||
    pathname === '/profile' ||
    pathname === '/history' ||
    pathname === '/dashboard'
  );
}

export function isRouteAllowedForUser(pathname, { isAuthenticated, role }) {
  if (!pathname) return false;

  if (!isAuthenticated) {
    return !isProtectedPathname(pathname);
  }

  if (AUTH_PATHS.has(pathname)) {
    return false;
  }

  if (pathname.startsWith('/mentor') || pathname === '/sessions/new') {
    return role === 'mentor';
  }

  if (pathname.startsWith('/student')) {
    return role === 'student';
  }

  return true;
}

export function getValidPreviousRoute({
  currentPathname,
  isAuthenticated = false,
  role = null,
  ignorePrefixes = [],
} = {}) {
  const idx = getHistoryIndex();
  if (idx <= 0) return null;

  const stack = readStack();
  const prev = stack[String(idx - 1)];
  if (!prev || !prev.pathname) return null;

  if (prev.pathname === currentPathname) return null;

  if (ignorePrefixes.some((prefix) => prev.pathname.startsWith(prefix))) {
    return null;
  }

  if (!isRouteAllowedForUser(prev.pathname, { isAuthenticated, role })) {
    return null;
  }

  return prev;
}
