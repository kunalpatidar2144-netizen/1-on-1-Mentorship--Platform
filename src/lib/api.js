import { supabase } from './supabase.js';

export async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export async function getFreshAccessToken({ forceRefresh = false } = {}) {
  if (!supabase) return null;

  const { data } = await supabase.auth.getSession();
  const currentSession = data?.session || null;
  const expiresAtMs = currentSession?.expires_at ? currentSession.expires_at * 1000 : 0;
  const isExpiringSoon = !expiresAtMs || expiresAtMs - Date.now() < 60 * 1000;

  if (!forceRefresh && currentSession?.access_token && !isExpiringSoon) {
    return currentSession.access_token;
  }

  const { data: refreshed, error } = await supabase.auth.refreshSession();
  if (!error && refreshed?.session?.access_token) {
    return refreshed.session.access_token;
  }

  if (!forceRefresh && currentSession?.access_token && (!expiresAtMs || expiresAtMs > Date.now())) {
    return currentSession.access_token;
  }

  return null;
}

export async function apiRequest(path, options = {}) {
  const token = await getAccessToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : { error: await response.text() };

  if (!response.ok) {
    const err = new Error(payload?.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = payload?.code;
    throw err;
  }

  return payload;
}
