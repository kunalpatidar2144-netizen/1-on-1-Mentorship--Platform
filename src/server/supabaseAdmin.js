import { createClient } from '@supabase/supabase-js';
import { getStarterCodeForLanguage } from '../lib/editorLanguages.js';

const rawSupabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const supabaseUrl = rawSupabaseUrl.trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    serviceRoleKey &&
    !supabaseUrl.includes('your-project-id') &&
    !serviceRoleKey.includes('your-supabase')
);

export const supabaseAdmin = isSupabaseConfigured
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

export async function verifySupabaseToken(token) {
  if (!supabaseAdmin || !token) {
    return null;
  }
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    return null;
  }
  return data.user;
}

export async function ensureUserProfile(user, fallbackRole, fallbackName) {
  if (!supabaseAdmin || !user) return null;

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Failed to query profile: ${fetchError.message}`);
  }
  if (existing) {
    return existing;
  }

  const metaRole = user.user_metadata?.role || fallbackRole || 'student';
  const safeRole = metaRole === 'mentor' ? 'mentor' : 'student';
  const safeName =
    (user.user_metadata?.full_name || fallbackName || user.email?.split('@')[0] || 'Participant').trim();

  const { data: created, error: insertError } = await supabaseAdmin
    .from('profiles')
    .upsert(
      {
        id: user.id,
        email: user.email || '',
        full_name: safeName,
        role: safeRole,
      },
      { onConflict: 'id' }
    )
    .select()
    .single();

  if (insertError) {
    throw new Error(`Failed to initialize profile: ${insertError.message}`);
  }
  return created;
}

export function getStarterCode(language = 'javascript') {
  return getStarterCodeForLanguage(language);
}
