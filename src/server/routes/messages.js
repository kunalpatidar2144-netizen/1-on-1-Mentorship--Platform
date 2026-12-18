import { Router } from 'express';
import { requireAuth, requireSessionParticipant } from '../middleware/auth.js';
import { supabaseAdmin } from '../supabaseAdmin.js';

export function createMessagesRouter(io) {
  const router = Router();

  router.get('/:id/messages', requireAuth, requireSessionParticipant, async (req, res) => {
    try {
      const { data: messages, error } = await supabaseAdmin
        .from('messages')
        .select('id, session_id, sender_id, content, created_at')
        .eq('session_id', req.sessionRecord.id)
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Load messages Supabase error:', error);
        return res.status(500).json({ error: 'Failed to load chat history.' });
      }

      const senderIds = Array.from(new Set((messages || []).map((m) => m.sender_id)));
      const { data: senders } = senderIds.length
        ? await supabaseAdmin
            .from('profiles')
            .select('id, full_name, role, avatar_url')
            .in('id', senderIds)
        : { data: [] };

      const senderMap = new Map((senders || []).map((s) => [s.id, s]));
      return res.json({
        messages: (messages || []).map((m) => ({
          ...m,
          sender: senderMap.get(m.sender_id) || null,
        })),
      });
    } catch (err) {
      console.error('Load messages error:', err);
      return res.status(500).json({ error: 'Unexpected error loading chat messages.' });
    }
  });

  router.post('/:id/messages', requireAuth, requireSessionParticipant, async (req, res) => {
    const { content } = req.body || {};
    if (typeof content !== 'string' || !content.trim() || content.length > 4000) {
      return res.status(400).json({ error: 'Message content must be 1 to 4000 characters.' });
    }

    try {
      const { data: message, error } = await supabaseAdmin
        .from('messages')
        .insert({
          session_id: req.sessionRecord.id,
          sender_id: req.user.id,
          content: content.trim(),
        })
        .select()
        .single();

      if (error || !message) {
        console.error('Send message Supabase error:', error);
        return res.status(500).json({ error: 'Failed to send message.' });
      }

      const messagePayload = {
        ...message,
        sender: {
          id: req.profile.id,
          full_name: req.profile.full_name,
          role: req.profile.role,
          avatar_url: req.profile.avatar_url,
        },
      };

      if (io) {
        io.to(`session:${req.sessionRecord.id}`).emit('chat:message', {
          message: messagePayload,
        });
      }

      return res.status(201).json({ message: messagePayload });
    } catch (err) {
      console.error('Send message error:', err);
      return res.status(500).json({ error: 'Unexpected error sending message.' });
    }
  });

  return router;
}

export default createMessagesRouter();
