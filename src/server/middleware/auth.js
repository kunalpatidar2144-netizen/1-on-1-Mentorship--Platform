import {
  isSupabaseConfigured,
  supabaseAdmin,
  verifySupabaseToken,
  ensureUserProfile,
} from '../supabaseAdmin.js';

export function requireConfigured(req, res, next) {
  if (!isSupabaseConfigured || !supabaseAdmin) {
    return res.status(503).json({
      error: 'Supabase is not configured. Please set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL, and VITE_SUPABASE_ANON_KEY in environment secrets.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }
  next();
}

export async function requireAuth(req, res, next) {
  if (!isSupabaseConfigured || !supabaseAdmin) {
    return res.status(503).json({
      error: 'Supabase is not configured.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const user = await verifySupabaseToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }

    const profile = await ensureUserProfile(user);
    req.user = user;
    req.profile = profile;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    return res.status(500).json({ error: 'Failed to verify authentication session.' });
  }
}

export function requireRole(expectedRole) {
  return (req, res, next) => {
    if (!req.profile || req.profile.role !== expectedRole) {
      return res.status(403).json({
        error: `Access denied. Only ${expectedRole}s can perform this action.`,
      });
    }
    next();
  };
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requireSessionParticipant(req, res, next) {
  const sessionId = String(req.params.id || '').trim();
  if (!sessionId) {
    return res.status(400).json({ error: 'Session ID is required.' });
  }
  if (!UUID_REGEX.test(sessionId)) {
    return res.status(400).json({ error: 'Invalid session ID format.' });
  }

  try {
    const { data: session, error } = await supabaseAdmin
      .from('sessions')
      .select('*')
      .eq('id', sessionId)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: 'Failed to verify session access.' });
    }
    if (!session) {
      return res.status(404).json({ error: 'Session not found.' });
    }

    const userId = req.user.id;
    if (session.mentor_id !== userId && session.student_id !== userId) {
      return res.status(403).json({
        error: 'You are not authorized to access this private session.',
      });
    }

    req.sessionRecord = session;
    next();
  } catch (err) {
    console.error('Participant verification error:', err);
    return res.status(500).json({ error: 'Failed to validate session permissions.' });
  }
}
