import crypto from 'crypto';
import { Router } from 'express';
import * as Y from 'yjs';
import {
  requireAuth,
  requireRole,
  requireSessionParticipant,
} from '../middleware/auth.js';
import { getStarterCode, supabaseAdmin } from '../supabaseAdmin.js';
import {
  extractLanguageFromYjsState,
  getLiveDocumentLanguage,
  getLiveDocumentPlainText,
  markLiveDocumentCompleted,
  setLiveDocumentLanguage,
} from '../yjs/yjsServer.js';
import {
  getEditorLanguageLabel,
  isSupportedEditorLanguage,
  normalizeEditorLanguage,
} from '../../lib/editorLanguages.js';

function isCheckConstraintError(error) {
  return Boolean(
    error &&
      (error.code === '23514' ||
        /check constraint|violates check/i.test(String(error.message || '')))
  );
}

function isMissingTableError(error) {
  return Boolean(
    error &&
      (error.code === '42P01' ||
        error.code === 'PGRST205' ||
        /could not find the table|does not exist/i.test(String(error.message || '')))
  );
}

function getMetadataHiddenIds(user) {
  const raw = user?.app_metadata?.hidden_history_session_ids;
  if (!Array.isArray(raw)) return [];
  return raw.filter((id) => typeof id === 'string' && id.trim().length > 0);
}

async function getHiddenSessionIdsForUser(user) {
  const hiddenSet = new Set(getMetadataHiddenIds(user));
  if (!user?.id) return hiddenSet;

  const { data, error } = await supabaseAdmin
    .from('session_history_visibility')
    .select('session_id')
    .eq('user_id', user.id)
    .eq('is_hidden', true);

  if (error) {
    if (!isMissingTableError(error)) {
      console.error('Load history visibility error:', error.message);
    }
    return hiddenSet;
  }

  for (const row of data || []) {
    if (row?.session_id) hiddenSet.add(row.session_id);
  }
  return hiddenSet;
}

function toLegacyDbLanguage(language) {
  return language === 'python' ? 'python' : 'javascript';
}

function formatSnapshotLabelWithLanguage(rawLabel, language) {
  const base =
    typeof rawLabel === 'string' && rawLabel.trim()
      ? rawLabel.trim().slice(0, 80)
      : 'Manual Snapshot';
  const langLabel = getEditorLanguageLabel(language);
  if (
    base.toLowerCase().includes(`(${langLabel.toLowerCase()})`) ||
    base.toLowerCase().includes(`(${language.toLowerCase()})`)
  ) {
    return base.slice(0, 80);
  }
  const suffix = ` (${langLabel})`;
  return `${base.slice(0, Math.max(1, 80 - suffix.length))}${suffix}`;
}

function resolveSnapshotLanguage(snapshot) {
  if (!snapshot) return 'javascript';
  if (snapshot.language && snapshot.language !== 'javascript') {
    return snapshot.language;
  }
  const label = String(snapshot.label || '');
  const match = label.match(/\(([^()]+)\)\s*$/);
  if (match?.[1]) {
    const resolved = normalizeEditorLanguage(match[1], '');
    if (resolved) return resolved;
  }
  return snapshot.language || 'javascript';
}

async function persistLanguageToSessionDocumentRow(sessionId, documentKey, language, fallbackStarterLanguage) {
  const { data: docRow, error: readErr } = await supabaseAdmin
    .from('session_documents')
    .select('session_id, document_key, yjs_state, plain_text, language')
    .eq('session_id', sessionId)
    .maybeSingle();

  if (readErr) {
    throw new Error(`Failed to read session document before language update: ${readErr.message}`);
  }

  const ydoc = new Y.Doc();
  try {
    if (docRow?.yjs_state) {
      const buf = Buffer.from(docRow.yjs_state, 'base64');
      if (buf.length > 0) {
        Y.applyUpdate(ydoc, new Uint8Array(buf));
      }
    } else {
      ydoc.getText('monaco').insert(0, getStarterCode(fallbackStarterLanguage || language));
    }

    ydoc.getMap('sessionMeta').set('language', language);
    const encodedState = Buffer.from(Y.encodeStateAsUpdate(ydoc)).toString('base64');
    const plainText = docRow?.plain_text ?? ydoc.getText('monaco').toString();

    let { error } = await supabaseAdmin.from('session_documents').upsert(
      {
        session_id: sessionId,
        document_key: docRow?.document_key || documentKey,
        yjs_state: encodedState,
        plain_text: plainText,
        language,
      },
      { onConflict: 'session_id' }
    );

    if (isCheckConstraintError(error)) {
      const retry = await supabaseAdmin.from('session_documents').upsert(
        {
          session_id: sessionId,
          document_key: docRow?.document_key || documentKey,
          yjs_state: encodedState,
          plain_text: plainText,
          language: toLegacyDbLanguage(language),
        },
        { onConflict: 'session_id' }
      );
      error = retry.error;
    }

    if (error) {
      console.error('Persist language to session_documents error:', error.message);
    }
  } finally {
    ydoc.destroy();
  }
}

export function createSessionsRouter(io) {
  const router = Router();

  async function enrichSessionsWithProfilesAndLanguage(sessions) {
    if (!sessions || sessions.length === 0) return [];
    const userIds = Array.from(
      new Set(
        sessions.flatMap((s) => [s.mentor_id, s.student_id].filter(Boolean))
      )
    );
    const sessionIds = sessions.map((s) => s.id).filter(Boolean);

    const [{ data: profiles }, { data: docs }] = await Promise.all([
      userIds.length
        ? supabaseAdmin
            .from('profiles')
            .select('id, email, full_name, role, bio, skills, avatar_url')
            .in('id', userIds)
        : Promise.resolve({ data: [] }),
      sessionIds.length
        ? supabaseAdmin
            .from('session_documents')
            .select('session_id, yjs_state, language')
            .in('session_id', sessionIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
    const docMap = new Map((docs || []).map((d) => [d.session_id, d]));

    return sessions.map((s) => {
      const doc = docMap.get(s.id);
      const liveLang = s.document_key ? getLiveDocumentLanguage(s.document_key) : null;
      const yjsLang = doc?.yjs_state ? extractLanguageFromYjsState(doc.yjs_state) : null;
      const resolvedLanguage =
        liveLang || yjsLang || (isSupportedEditorLanguage(s.language) ? s.language : 'javascript');

      return {
        ...s,
        language: resolvedLanguage,
        mentor: profileMap.get(s.mentor_id) || null,
        student: s.student_id ? profileMap.get(s.student_id) || null : null,
      };
    });
  }

  // List sessions for authenticated mentor or student
  router.get('/', requireAuth, async (req, res) => {
    const userId = req.user.id;
    const statusFilter = req.query.status;
    const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : null;
    const rawOffset = req.query.offset !== undefined ? Number(req.query.offset) : 0;

    try {
      let query = supabaseAdmin
        .from('sessions')
        .select('*')
        .or(`mentor_id.eq.${userId},student_id.eq.${userId}`)
        .order('created_at', { ascending: false });

      if (statusFilter && ['pending', 'active', 'completed'].includes(statusFilter)) {
        query = query.eq('status', statusFilter);
      }

      if (Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 100) {
        const safeOffset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
        query = query.range(safeOffset, safeOffset + rawLimit - 1);
      }

      const [{ data: sessions, error }, hiddenIds] = await Promise.all([
        query,
        getHiddenSessionIdsForUser(req.user),
      ]);
      if (error) {
        return res.status(500).json({ error: 'Failed to load sessions.' });
      }

      const visibleSessions = (sessions || []).filter((s) => !hiddenIds.has(s.id));
      const enriched = await enrichSessionsWithProfilesAndLanguage(visibleSessions);
      return res.json({ sessions: enriched });
    } catch (err) {
      console.error('List sessions error:', err);
      return res.status(500).json({ error: 'Unexpected error loading sessions.' });
    }
  });

  // Create a new 1-on-1 coding session (Mentor only)
  router.post('/', requireAuth, requireRole('mentor'), async (req, res) => {
    const { title, description = '', language = 'javascript', expiresInHours = 24 } = req.body || {};

    if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 120) {
      return res.status(400).json({ error: 'Session title must be between 3 and 120 characters.' });
    }
    const normalizedLanguage = normalizeEditorLanguage(language, '');
    if (!normalizedLanguage) {
      return res.status(400).json({ error: 'Unsupported programming language selected.' });
    }

    const hours = Number(expiresInHours);
    const safeHours = Number.isFinite(hours) && hours >= 1 && hours <= 168 ? hours : 24;
    const expiresAt = new Date(Date.now() + safeHours * 3600 * 1000).toISOString();
    const joinToken = crypto.randomBytes(16).toString('base64url');
    const documentKey = `session_${crypto.randomUUID()}`;

    try {
      let { data: session, error: sessionErr } = await supabaseAdmin
        .from('sessions')
        .insert({
          mentor_id: req.user.id,
          title: title.trim(),
          description: typeof description === 'string' ? description.trim().slice(0, 1000) : '',
          language: normalizedLanguage,
          status: 'pending',
          join_token: joinToken,
          document_key: documentKey,
          expires_at: expiresAt,
        })
        .select()
        .single();

      if (isCheckConstraintError(sessionErr)) {
        const retry = await supabaseAdmin
          .from('sessions')
          .insert({
            mentor_id: req.user.id,
            title: title.trim(),
            description: typeof description === 'string' ? description.trim().slice(0, 1000) : '',
            language: toLegacyDbLanguage(normalizedLanguage),
            status: 'pending',
            join_token: joinToken,
            document_key: documentKey,
            expires_at: expiresAt,
          })
          .select()
          .single();
        session = retry.data;
        sessionErr = retry.error;
      }

      if (sessionErr || !session) {
        console.error('Create session error:', sessionErr);
        return res.status(500).json({ error: 'Failed to create coding session.' });
      }

      // Initialize persisted Yjs document with starter code + sessionMeta language
      const starterText = getStarterCode(normalizedLanguage);
      const ydoc = new Y.Doc();
      ydoc.getText('monaco').insert(0, starterText);
      ydoc.getMap('sessionMeta').set('language', normalizedLanguage);
      const encodedState = Buffer.from(Y.encodeStateAsUpdate(ydoc)).toString('base64');
      ydoc.destroy();

      let { error: docErr } = await supabaseAdmin.from('session_documents').insert({
        session_id: session.id,
        document_key: documentKey,
        yjs_state: encodedState,
        plain_text: starterText,
        language: normalizedLanguage,
      });

      if (isCheckConstraintError(docErr)) {
        const retryDoc = await supabaseAdmin.from('session_documents').insert({
          session_id: session.id,
          document_key: documentKey,
          yjs_state: encodedState,
          plain_text: starterText,
          language: toLegacyDbLanguage(normalizedLanguage),
        });
        docErr = retryDoc.error;
      }

      if (docErr) {
        console.error('Initialize session document error:', docErr);
      }

      const [enriched] = await enrichSessionsWithProfilesAndLanguage([
        { ...session, language: normalizedLanguage },
      ]);
      return res.status(201).json({ session: { ...enriched, language: normalizedLanguage } });
    } catch (err) {
      console.error('Create session unexpected error:', err);
      return res.status(500).json({ error: 'Unexpected error creating session.' });
    }
  });

  // Preview a session invite token before joining
  router.get('/lookup/:token', requireAuth, async (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!token) {
      return res.status(400).json({ error: 'Join token is required.' });
    }

    try {
      const { data: session, error } = await supabaseAdmin
        .from('sessions')
        .select('id, mentor_id, student_id, title, description, language, status, document_key, expires_at, created_at')
        .eq('join_token', token)
        .maybeSingle();

      if (error) {
        return res.status(500).json({ error: 'Failed to validate session invite.' });
      }
      if (!session) {
        return res.status(404).json({ error: 'Invalid session invite link.' });
      }

      const [{ data: mentor }, { data: doc }] = await Promise.all([
        supabaseAdmin
          .from('profiles')
          .select('id, full_name, email, bio, skills, avatar_url')
          .eq('id', session.mentor_id)
          .maybeSingle(),
        supabaseAdmin
          .from('session_documents')
          .select('yjs_state, language')
          .eq('session_id', session.id)
          .maybeSingle(),
      ]);

      const resolvedLanguage =
        getLiveDocumentLanguage(session.document_key) ||
        extractLanguageFromYjsState(doc?.yjs_state) ||
        session.language;

      const isExpired = Boolean(
        session.expires_at &&
          new Date(session.expires_at).getTime() < Date.now() &&
          session.student_id !== req.user.id &&
          session.mentor_id !== req.user.id
      );

      const alreadyParticipant =
        session.mentor_id === req.user.id || session.student_id === req.user.id;
      const isFull = Boolean(session.student_id && session.student_id !== req.user.id);

      return res.json({
        preview: {
          id: session.id,
          title: session.title,
          description: session.description,
          language: resolvedLanguage,
          status: session.status,
          expires_at: session.expires_at,
          created_at: session.created_at,
          mentor: mentor || null,
          is_expired: isExpired,
          is_full: isFull,
          already_participant: alreadyParticipant,
          is_mentor_owner: session.mentor_id === req.user.id,
        },
      });
    } catch (err) {
      console.error('Lookup token error:', err);
      return res.status(500).json({ error: 'Failed to inspect invite link.' });
    }
  });

  // Join a session using its unique token
  router.post('/join/:token', requireAuth, async (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!token) {
      return res.status(400).json({ error: 'Join token is required.' });
    }

    try {
      const { data: session, error } = await supabaseAdmin
        .from('sessions')
        .select('*')
        .eq('join_token', token)
        .maybeSingle();

      if (error) {
        return res.status(500).json({ error: 'Failed to verify session link.' });
      }
      if (!session) {
        return res.status(404).json({ error: 'Invalid session joining link.' });
      }

      // If the user is already the mentor or already assigned student, let them enter (or view completed)
      if (session.mentor_id === req.user.id || session.student_id === req.user.id) {
        const [enriched] = await enrichSessionsWithProfilesAndLanguage([session]);
        return res.json({ session: enriched });
      }

      if (req.profile.role !== 'student') {
        return res.status(403).json({
          error: 'Only student accounts can claim a student seat via an invite link.',
        });
      }

      if (session.status === 'completed') {
        return res.status(410).json({ error: 'This coding session has already ended.' });
      }

      if (session.expires_at && new Date(session.expires_at).getTime() < Date.now()) {
        return res.status(410).json({ error: 'This session invite link has expired.' });
      }

      if (session.student_id && session.student_id !== req.user.id) {
        return res.status(403).json({
          error: 'This 1-on-1 session already has an assigned student.',
        });
      }

      // Atomically claim the single student slot where student_id is still null
      const updatePayload = {
        student_id: req.user.id,
        status: session.status === 'pending' ? 'active' : session.status,
        started_at: session.started_at || new Date().toISOString(),
      };

      const { data: updated, error: updateErr } = await supabaseAdmin
        .from('sessions')
        .update(updatePayload)
        .eq('id', session.id)
        .is('student_id', null)
        .select()
        .maybeSingle();

      if (updateErr) {
        return res.status(500).json({ error: 'Failed to join session.' });
      }
      if (!updated) {
        return res.status(409).json({
          error: 'Another student has already claimed this 1-on-1 session.',
        });
      }

      const [enriched] = await enrichSessionsWithProfilesAndLanguage([updated]);
      if (io) {
        io.to(`session:${updated.id}`).emit('session:updated', { session: enriched });
      }
      return res.json({ session: enriched });
    } catch (err) {
      console.error('Join session error:', err);
      return res.status(500).json({ error: 'Unexpected error joining session.' });
    }
  });

  // Get full authorized session details
  router.get('/:id', requireAuth, requireSessionParticipant, async (req, res) => {
    try {
      const [enriched] = await enrichSessionsWithProfilesAndLanguage([req.sessionRecord]);
      const { data: doc } = await supabaseAdmin
        .from('session_documents')
        .select('session_id, document_key, plain_text, language, updated_at')
        .eq('session_id', req.sessionRecord.id)
        .maybeSingle();

      return res.json({
        session: enriched,
        document: doc
          ? {
              ...doc,
              language: enriched.language,
            }
          : null,
      });
    } catch (err) {
      console.error('Session detail error:', err);
      return res.status(500).json({ error: 'Failed to load session details.' });
    }
  });

  // Start session manually (Mentor only)
  router.post('/:id/start', requireAuth, requireRole('mentor'), requireSessionParticipant, async (req, res) => {
    const session = req.sessionRecord;
    if (session.mentor_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the owning mentor can start this session.' });
    }
    if (session.status === 'completed') {
      return res.status(400).json({ error: 'Completed sessions cannot be restarted.' });
    }

    try {
      const { data: updated, error } = await supabaseAdmin
        .from('sessions')
        .update({
          status: 'active',
          started_at: session.started_at || new Date().toISOString(),
        })
        .eq('id', session.id)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: 'Failed to start session.' });
      }

      const [enriched] = await enrichSessionsWithProfilesAndLanguage([updated]);
      if (io) {
        io.to(`session:${updated.id}`).emit('session:status-changed', {
          status: updated.status,
          session: enriched,
        });
      }
      return res.json({ session: enriched });
    } catch (err) {
      console.error('Start session error:', err);
      return res.status(500).json({ error: 'Unexpected error starting session.' });
    }
  });

  // End session & save final code snapshot (Mentor only)
  router.post('/:id/end', requireAuth, requireRole('mentor'), requireSessionParticipant, async (req, res) => {
    const session = req.sessionRecord;
    if (session.mentor_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the owning mentor can end this session.' });
    }

    try {
      await markLiveDocumentCompleted(session.document_key);

      const finalCodeFromLive = getLiveDocumentPlainText(session.document_key);
      let codeToSave = finalCodeFromLive;
      let activeLanguage = getLiveDocumentLanguage(session.document_key) || session.language;

      const { data: doc } = await supabaseAdmin
        .from('session_documents')
        .select('plain_text, yjs_state, language')
        .eq('session_id', session.id)
        .maybeSingle();

      if (codeToSave === null) {
        codeToSave = doc?.plain_text || '';
      }
      if (!getLiveDocumentLanguage(session.document_key)) {
        activeLanguage =
          extractLanguageFromYjsState(doc?.yjs_state) || doc?.language || session.language;
      }

      if (codeToSave && codeToSave.trim().length > 0) {
        const snapshotPayload = {
          session_id: session.id,
          created_by: req.user.id,
          language: activeLanguage,
          code: codeToSave,
          label: formatSnapshotLabelWithLanguage('Final Session Snapshot', activeLanguage),
        };

        const { error: snapErr } = await supabaseAdmin
          .from('code_snapshots')
          .insert(snapshotPayload);

        if (isCheckConstraintError(snapErr)) {
          await supabaseAdmin.from('code_snapshots').insert({
            ...snapshotPayload,
            language: toLegacyDbLanguage(activeLanguage),
          });
        }
      }

      const { data: updated, error } = await supabaseAdmin
        .from('sessions')
        .update({
          status: 'completed',
          ended_at: new Date().toISOString(),
        })
        .eq('id', session.id)
        .select()
        .single();

      if (error) {
        return res.status(500).json({ error: 'Failed to end session.' });
      }

      const [enriched] = await enrichSessionsWithProfilesAndLanguage([updated]);
      if (io) {
        io.to(`session:${updated.id}`).emit('session:status-changed', {
          status: 'completed',
          session: enriched,
        });
      }
      return res.json({ session: enriched });
    } catch (err) {
      console.error('End session error:', err);
      return res.status(500).json({ error: 'Unexpected error ending session.' });
    }
  });

  // Switch editor language across any supported Monaco language (Mentor or Student)
  router.patch('/:id/language', requireAuth, requireSessionParticipant, async (req, res) => {
    const { language } = req.body || {};
    const normalizedLanguage = normalizeEditorLanguage(language, '');
    if (!normalizedLanguage) {
      return res.status(400).json({ error: 'Unsupported programming language selected.' });
    }
    if (req.sessionRecord.status === 'completed') {
      return res.status(400).json({ error: 'Cannot modify a completed session.' });
    }

    try {
      // 1. Update live Yjs room (if active) or persisted session_documents Yjs state
      const updatedLive = await setLiveDocumentLanguage(
        req.sessionRecord.document_key,
        normalizedLanguage
      );
      if (!updatedLive) {
        await persistLanguageToSessionDocumentRow(
          req.sessionRecord.id,
          req.sessionRecord.document_key,
          normalizedLanguage,
          req.sessionRecord.language
        );
      }

      // 2. Persist to sessions.language & session_documents.language when supported by DB constraint
      let { error: sessionUpdateErr } = await supabaseAdmin
        .from('sessions')
        .update({ language: normalizedLanguage })
        .eq('id', req.sessionRecord.id);

      if (isCheckConstraintError(sessionUpdateErr)) {
        const legacyFallback = toLegacyDbLanguage(normalizedLanguage);
        if (req.sessionRecord.language !== legacyFallback) {
          await supabaseAdmin
            .from('sessions')
            .update({ language: legacyFallback })
            .eq('id', req.sessionRecord.id);
        }
        sessionUpdateErr = null;
      }

      if (sessionUpdateErr) {
        return res.status(500).json({ error: 'Failed to update session language.' });
      }

      const { error: docLangErr } = await supabaseAdmin
        .from('session_documents')
        .update({ language: normalizedLanguage })
        .eq('session_id', req.sessionRecord.id);

      if (isCheckConstraintError(docLangErr)) {
        await supabaseAdmin
          .from('session_documents')
          .update({ language: toLegacyDbLanguage(normalizedLanguage) })
          .eq('session_id', req.sessionRecord.id);
      }

      if (io) {
        io.to(`session:${req.sessionRecord.id}`).emit('session:language-changed', {
          language: normalizedLanguage,
          changedBy: req.profile.full_name,
          changedByUserId: req.user.id,
        });
      }
      return res.json({ language: normalizedLanguage });
    } catch (err) {
      console.error('Language update error:', err);
      return res.status(500).json({ error: 'Unexpected error updating language.' });
    }
  });

  // List code snapshots for an authorized session
  router.get('/:id/snapshots', requireAuth, requireSessionParticipant, async (req, res) => {
    try {
      const { data: snapshots, error } = await supabaseAdmin
        .from('code_snapshots')
        .select('id, session_id, created_by, language, code, label, created_at')
        .eq('session_id', req.sessionRecord.id)
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(500).json({ error: 'Failed to load code snapshots.' });
      }

      const authorIds = Array.from(new Set((snapshots || []).map((s) => s.created_by)));
      const { data: authors } = authorIds.length
        ? await supabaseAdmin
            .from('profiles')
            .select('id, full_name, role')
            .in('id', authorIds)
        : { data: [] };
      const authorMap = new Map((authors || []).map((a) => [a.id, a]));

      return res.json({
        snapshots: (snapshots || []).map((snap) => ({
          ...snap,
          language: resolveSnapshotLanguage(snap),
          author: authorMap.get(snap.created_by) || null,
        })),
      });
    } catch (err) {
      console.error('List snapshots error:', err);
      return res.status(500).json({ error: 'Unexpected error loading snapshots.' });
    }
  });

  // Save a code snapshot manually
  router.post('/:id/snapshots', requireAuth, requireSessionParticipant, async (req, res) => {
    const { code, language, label = 'Manual Snapshot' } = req.body || {};
    const requestedLang = normalizeEditorLanguage(language, '');
    const liveLang = getLiveDocumentLanguage(req.sessionRecord.document_key);
    const safeLang = requestedLang || liveLang || req.sessionRecord.language || 'javascript';

    const codeBody =
      typeof code === 'string'
        ? code
        : getLiveDocumentPlainText(req.sessionRecord.document_key) || '';

    if (!codeBody.trim()) {
      return res.status(400).json({ error: 'Cannot save an empty code snapshot.' });
    }

    const cleanLabel = formatSnapshotLabelWithLanguage(label, safeLang);

    try {
      let { data: snapshot, error } = await supabaseAdmin
        .from('code_snapshots')
        .insert({
          session_id: req.sessionRecord.id,
          created_by: req.user.id,
          language: safeLang,
          code: codeBody,
          label: cleanLabel,
        })
        .select()
        .single();

      if (isCheckConstraintError(error)) {
        const retry = await supabaseAdmin
          .from('code_snapshots')
          .insert({
            session_id: req.sessionRecord.id,
            created_by: req.user.id,
            language: toLegacyDbLanguage(safeLang),
            code: codeBody,
            label: cleanLabel,
          })
          .select()
          .single();
        snapshot = retry.data;
        error = retry.error;
      }

      if (error) {
        return res.status(500).json({ error: 'Failed to save code snapshot.' });
      }

      return res.status(201).json({
        snapshot: {
          ...snapshot,
          language: safeLang,
          author: {
            id: req.profile.id,
            full_name: req.profile.full_name,
            role: req.profile.role,
          },
        },
      });
    } catch (err) {
      console.error('Create snapshot error:', err);
      return res.status(500).json({ error: 'Unexpected error saving snapshot.' });
    }
  });

  // Hide a session from the authenticated user's personal history ONLY.
  // Never deletes or mutates shared session, message, snapshot, document, or co-participant data.
  router.delete('/:id/history', requireAuth, requireSessionParticipant, async (req, res) => {
    const sessionId = req.sessionRecord.id;
    const userId = req.user.id;

    try {
      const { error } = await supabaseAdmin
        .from('session_history_visibility')
        .upsert(
          {
            session_id: sessionId,
            user_id: userId,
            is_hidden: true,
            hidden_at: new Date().toISOString(),
          },
          { onConflict: 'session_id,user_id' }
        );

      if (error) {
        if (!isMissingTableError(error)) {
          console.error('Hide session history error:', error.message);
          return res.status(500).json({ error: 'Failed to remove session from history.' });
        }

        // Seamless per-user fallback using server-managed app_metadata if migration 002 hasn't run yet
        const currentHidden = getMetadataHiddenIds(req.user);
        const nextHidden = Array.from(new Set([...currentHidden, sessionId]));
        const { error: metaErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
          app_metadata: {
            ...(req.user.app_metadata || {}),
            hidden_history_session_ids: nextHidden,
          },
        });

        if (metaErr) {
          console.error('Fallback hide session history error:', metaErr.message);
          return res.status(500).json({ error: 'Failed to remove session from history.' });
        }
      }

      return res.json({
        ok: true,
        sessionId,
      });
    } catch (err) {
      console.error('Delete session history error:', err);
      return res.status(500).json({ error: 'Unexpected error removing session from history.' });
    }
  });

  return router;
}
