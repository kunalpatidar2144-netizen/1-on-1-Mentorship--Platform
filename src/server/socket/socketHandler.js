import {
  ensureUserProfile,
  isSupabaseConfigured,
  supabaseAdmin,
  verifySupabaseToken,
} from '../supabaseAdmin.js';

export function setupSocketHandlers(io) {
  // Track connected participants per sessionId: Map<sessionId, Map<socketId, participantInfo>>
  const roomParticipants = new Map();

  function getRoomList(sessionId) {
    const map = roomParticipants.get(sessionId);
    return map ? Array.from(map.values()) : [];
  }

  io.use(async (socket, next) => {
    if (!isSupabaseConfigured || !supabaseAdmin) {
      return next(new Error('SUPABASE_NOT_CONFIGURED'));
    }

    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const user = await verifySupabaseToken(token);
      if (!user) {
        return next(new Error('Invalid authentication token'));
      }
      const profile = await ensureUserProfile(user);
      socket.data.user = user;
      socket.data.profile = profile;
      next();
    } catch (err) {
      console.error('Socket auth error:', err);
      next(new Error('Authentication verification failed'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.user.id;
    const profile = socket.data.profile;

    socket.on('session:join', async ({ sessionId } = {}, ack) => {
      try {
        const requestedSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
        if (!requestedSessionId) {
          return ack?.({ error: 'Session ID is required.' });
        }

        const { data: session, error } = await supabaseAdmin
          .from('sessions')
          .select('id, mentor_id, student_id, status, language, ended_at')
          .eq('id', requestedSessionId)
          .maybeSingle();

        if (error) {
          console.error('Socket session:join lookup error:', error);
          return ack?.({ error: 'Failed to verify session.' });
        }
        if (!session) {
          return ack?.({ error: 'Session not found.' });
        }

        if (session.mentor_id !== userId && session.student_id !== userId) {
          return ack?.({ error: 'Unauthorized: You are not a participant of this session.' });
        }

        const canonicalSessionId = session.id;
        const roomName = `session:${canonicalSessionId}`;

        // Leave any previous session rooms on this socket
        for (const joinedRoom of socket.rooms) {
          if (joinedRoom.startsWith('session:') && joinedRoom !== roomName) {
            const oldSessionId = joinedRoom.replace('session:', '');
            socket.leave(joinedRoom);
            roomParticipants.get(oldSessionId)?.delete(socket.id);
            io.to(joinedRoom).emit('session:participants', {
              participants: getRoomList(oldSessionId),
            });
          }
        }

        await socket.join(roomName);
        socket.data.activeSessionId = canonicalSessionId;

        if (!roomParticipants.has(canonicalSessionId)) {
          roomParticipants.set(canonicalSessionId, new Map());
        }
        roomParticipants.get(canonicalSessionId).set(socket.id, {
          socketId: socket.id,
          userId: profile.id,
          fullName: profile.full_name,
          role: profile.role,
          avatarUrl: profile.avatar_url,
          joinedAt: new Date().toISOString(),
        });

        const participants = getRoomList(canonicalSessionId);
        io.to(roomName).emit('session:participants', { participants });
        ack?.({
          ok: true,
          sessionId: canonicalSessionId,
          participants,
          status: session.status,
          ended_at: session.ended_at || null,
        });
      } catch (err) {
        console.error('Socket session:join error:', err);
        ack?.({ error: 'Failed to join session room.' });
      }
    });

    socket.on('chat:send', async ({ sessionId, content } = {}, ack) => {
      try {
        const targetSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
        if (!targetSessionId || socket.data.activeSessionId !== targetSessionId) {
          return ack?.({ error: 'Not joined to this session room.' });
        }
        if (typeof content !== 'string' || !content.trim() || content.length > 4000) {
          return ack?.({ error: 'Message must be 1 to 4000 characters.' });
        }

        const { data: session, error: sessionErr } = await supabaseAdmin
          .from('sessions')
          .select('id, mentor_id, student_id')
          .eq('id', targetSessionId)
          .maybeSingle();

        if (sessionErr) {
          console.error('Socket chat:send session lookup error:', sessionErr);
          return ack?.({ error: 'Failed to verify session.' });
        }

        if (!session || (session.mentor_id !== userId && session.student_id !== userId)) {
          return ack?.({ error: 'Unauthorized message target.' });
        }

        const { data: saved, error } = await supabaseAdmin
          .from('messages')
          .insert({
            session_id: session.id,
            sender_id: userId,
            content: content.trim(),
          })
          .select()
          .single();

        if (error || !saved) {
          console.error('Socket chat:send Supabase insert error:', error);
          return ack?.({ error: 'Failed to persist message.' });
        }

        const messagePayload = {
          ...saved,
          sender: {
            id: profile.id,
            full_name: profile.full_name,
            role: profile.role,
            avatar_url: profile.avatar_url,
          },
        };

        io.to(`session:${session.id}`).emit('chat:message', { message: messagePayload });
        ack?.({ ok: true, message: messagePayload });
      } catch (err) {
        console.error('Socket chat:send error:', err);
        ack?.({ error: 'Failed to send chat message.' });
      }
    });

    socket.on('chat:typing', ({ sessionId, isTyping }) => {
      if (sessionId && socket.data.activeSessionId === sessionId) {
        socket.to(`session:${sessionId}`).emit('chat:typing', {
          userId: profile.id,
          fullName: profile.full_name,
          isTyping: Boolean(isTyping),
        });
      }
    });

    // WebRTC 1-on-1 signaling events (scoped strictly to authorized session room)
    socket.on('webrtc:ready', ({ sessionId }) => {
      if (sessionId && socket.data.activeSessionId === sessionId) {
        socket.to(`session:${sessionId}`).emit('webrtc:ready', {
          fromSocketId: socket.id,
          fromUserId: profile.id,
          fullName: profile.full_name,
          role: profile.role,
        });
      }
    });

    socket.on('webrtc:offer', ({ sessionId, offer }) => {
      if (sessionId && socket.data.activeSessionId === sessionId && offer) {
        socket.to(`session:${sessionId}`).emit('webrtc:offer', {
          fromSocketId: socket.id,
          fromUserId: profile.id,
          fullName: profile.full_name,
          offer,
        });
      }
    });

    socket.on('webrtc:answer', ({ sessionId, answer }) => {
      if (sessionId && socket.data.activeSessionId === sessionId && answer) {
        socket.to(`session:${sessionId}`).emit('webrtc:answer', {
          fromSocketId: socket.id,
          fromUserId: profile.id,
          answer,
        });
      }
    });

    socket.on('webrtc:ice-candidate', ({ sessionId, candidate }) => {
      if (sessionId && socket.data.activeSessionId === sessionId && candidate) {
        socket.to(`session:${sessionId}`).emit('webrtc:ice-candidate', {
          fromSocketId: socket.id,
          fromUserId: profile.id,
          candidate,
        });
      }
    });

    const VALID_PERMISSIONS = new Set([
      'not_requested',
      'requesting',
      'granted',
      'denied',
      'unavailable',
    ]);

    socket.on('webrtc:media-state', ({ sessionId, micEnabled, cameraEnabled, micPermission, cameraPermission }) => {
      if (sessionId && socket.data.activeSessionId === sessionId) {
        socket.to(`session:${sessionId}`).emit('webrtc:media-state', {
          fromUserId: profile.id,
          micEnabled: Boolean(micEnabled),
          cameraEnabled: Boolean(cameraEnabled),
          micPermission: VALID_PERMISSIONS.has(micPermission) ? micPermission : undefined,
          cameraPermission: VALID_PERMISSIONS.has(cameraPermission) ? cameraPermission : undefined,
        });
      }
    });

    socket.on('webrtc:hangup', ({ sessionId }) => {
      if (sessionId && socket.data.activeSessionId === sessionId) {
        socket.to(`session:${sessionId}`).emit('webrtc:hangup', {
          fromUserId: profile.id,
          fullName: profile.full_name,
        });
      }
    });

    socket.on('disconnect', () => {
      const activeId = socket.data.activeSessionId;
      if (activeId && roomParticipants.has(activeId)) {
        roomParticipants.get(activeId).delete(socket.id);
        const participants = getRoomList(activeId);
        io.to(`session:${activeId}`).emit('session:participants', { participants });
        socket.to(`session:${activeId}`).emit('webrtc:peer-disconnected', {
          fromUserId: profile.id,
          fullName: profile.full_name,
        });
        if (participants.length === 0) {
          roomParticipants.delete(activeId);
        }
      }
    });
  });
}
