import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api.js';
import {
  MEDIA_PERMISSION_STATES,
  checkMediaEnvironment,
  classifyMediaError,
  getMediaPermissionSnapshot,
  inspectAvailableMediaDevices,
  isValidMediaPermissionState,
  queryMediaPermissionState,
} from '@/lib/mediaPermissions.js';

function getLiveTracks(stream, kind) {
  if (!stream) return [];
  const tracks = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
  return tracks.filter((track) => track.readyState === 'live');
}

function buildCombinedStream(audioTracks = [], videoTracks = []) {
  const all = [...audioTracks, ...videoTracks].filter(
    (track) => track && track.readyState === 'live'
  );
  return all.length > 0 ? new MediaStream(all) : null;
}

const HARDWARE_FALLBACK_ERRORS = new Set([
  'NotFoundError',
  'DevicesNotFoundError',
  'NotReadableError',
  'TrackStartError',
  'OverconstrainedError',
  'ConstraintNotSatisfiedError',
]);

const INITIAL_REMOTE_MEDIA_STATE = {
  micEnabled: false,
  cameraEnabled: false,
  micPermission: MEDIA_PERMISSION_STATES.NOT_REQUESTED,
  cameraPermission: MEDIA_PERMISSION_STATES.NOT_REQUESTED,
};

function getConsentStorageKey(sessionId, userId) {
  if (!sessionId || !userId) return null;
  return `mentorlink:media-consent:${sessionId}:${userId}`;
}

function readStoredConsent(sessionId, userId) {
  const key = getConsentStorageKey(sessionId, userId);
  if (!key || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key) === 'granted';
  } catch {
    return false;
  }
}

function writeStoredConsent(sessionId, userId) {
  const key = getConsentStorageKey(sessionId, userId);
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, 'granted');
  } catch {
    // Ignore storage quota/private mode errors
  }
}

export function useWebRTC({ socket, sessionId, profile }) {
  const [callStatus, setCallStatus] = useState('idle'); // idle | connecting | connected | reconnecting | ended | error
  const [callError, setCallError] = useState('');
  const [mediaError, setMediaError] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micEnabled, setMicEnabled] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState(
    MEDIA_PERMISSION_STATES.NOT_REQUESTED
  );
  const [cameraPermissionState, setCameraPermissionState] = useState(
    MEDIA_PERMISSION_STATES.NOT_REQUESTED
  );
  const [requestingMic, setRequestingMic] = useState(false);
  const [requestingCamera, setRequestingCamera] = useState(false);
  const [remoteMediaState, setRemoteMediaState] = useState(INITIAL_REMOTE_MEDIA_STATE);
  const [callDurationSeconds, setCallDurationSeconds] = useState(0);
  const [hasMediaConsent, setHasMediaConsent] = useState(() =>
    readStoredConsent(sessionId, profile?.id)
  );
  const [consentPromptOpen, setConsentPromptOpen] = useState(false);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const iceConfigRef = useRef([{ urls: 'stun:stun.l.google.com:19302' }]);
  const callActiveRef = useRef(false);
  const mountedRef = useRef(true);
  const mediaEpochRef = useRef(0);
  const hasMediaConsentRef = useRef(hasMediaConsent);
  hasMediaConsentRef.current = hasMediaConsent;
  const pendingConsentActionRef = useRef(null);
  const mediaStateRef = useRef({ micEnabled: false, cameraEnabled: false });
  mediaStateRef.current = { micEnabled, cameraEnabled };

  const permissionStateRef = useRef({
    micPermissionState: MEDIA_PERMISSION_STATES.NOT_REQUESTED,
    cameraPermissionState: MEDIA_PERMISSION_STATES.NOT_REQUESTED,
  });

  // Passively track browser Permissions API state without ever blocking getUserMedia()
  const permissionSnapshotRef = useRef({ video: 'unknown', audio: 'unknown' });

  const isInitiator = profile?.role === 'mentor';

  const setMicPermission = useCallback((nextState) => {
    permissionStateRef.current.micPermissionState = nextState;
    if (mountedRef.current) {
      setMicPermissionState(nextState);
    }
  }, []);

  const setCameraPermission = useCallback((nextState) => {
    permissionStateRef.current.cameraPermissionState = nextState;
    if (mountedRef.current) {
      setCameraPermissionState(nextState);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Sync per-user, per-session in-app consent on session or user switch
  useEffect(() => {
    const stored = readStoredConsent(sessionId, profile?.id);
    hasMediaConsentRef.current = stored;
    setHasMediaConsent(stored);
    setConsentPromptOpen(false);
    pendingConsentActionRef.current = null;
  }, [sessionId, profile?.id]);

  // Fetch STUN/TURN configuration from backend with unmount cleanup
  useEffect(() => {
    const controller = new AbortController();
    apiRequest('/api/webrtc/ice-config', { signal: controller.signal })
      .then((res) => {
        if (Array.isArray(res.iceServers) && res.iceServers.length > 0) {
          iceConfigRef.current = res.iceServers;
        }
      })
      .catch(() => {
        // Retain default Google STUN fallback
      });
    return () => controller.abort();
  }, []);

  // Track active call duration
  useEffect(() => {
    if (callStatus !== 'connected') return undefined;
    const timer = setInterval(() => {
      setCallDurationSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callStatus]);

  const emitMediaState = useCallback(
    (nextMic, nextCam, overrides = {}) => {
      if (socket?.connected && sessionId) {
        const micPermission =
          overrides.micPermission || permissionStateRef.current.micPermissionState;
        const cameraPermission =
          overrides.cameraPermission || permissionStateRef.current.cameraPermissionState;

        socket.emit('webrtc:media-state', {
          sessionId,
          micEnabled: Boolean(nextMic),
          cameraEnabled: Boolean(nextCam),
          micPermission,
          cameraPermission,
        });
      }
    },
    [sessionId, socket]
  );

  const cleanupPeerConnection = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingCandidatesRef.current = [];
    if (mountedRef.current) {
      setRemoteStream(null);
    }
  }, []);

  const stopTracksOfKind = useCallback((kind) => {
    const current = localStreamRef.current;
    if (!current) return;
    const tracksToStop =
      kind === 'audio' ? current.getAudioTracks() : current.getVideoTracks();
    tracksToStop.forEach((track) => {
      track.onended = null;
      track.stop();
    });

    const remainingAudio = kind === 'audio' ? [] : getLiveTracks(current, 'audio');
    const remainingVideo = kind === 'video' ? [] : getLiveTracks(current, 'video');
    const nextStream = buildCombinedStream(remainingAudio, remainingVideo);
    localStreamRef.current = nextStream;
    if (mountedRef.current) {
      setLocalStream(nextStream);
    }
  }, []);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      localStreamRef.current = null;
    }
    if (mountedRef.current) {
      setLocalStream(null);
      setMicEnabled(false);
      setCameraEnabled(false);
    }
  }, []);

  const createPeerConnection = useCallback(() => {
    cleanupPeerConnection();

    const pc = new RTCPeerConnection({
      iceServers: iceConfigRef.current,
    });

    const liveAudio = getLiveTracks(localStreamRef.current, 'audio');
    const liveVideo = getLiveTracks(localStreamRef.current, 'video');

    if (liveAudio.length > 0) {
      liveAudio.forEach((track) => pc.addTrack(track, localStreamRef.current));
    } else if (typeof pc.addTransceiver === 'function') {
      // Allow receiving remote audio even when local microphone permission is denied/unavailable
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    if (liveVideo.length > 0) {
      liveVideo.forEach((track) => pc.addTrack(track, localStreamRef.current));
    } else if (typeof pc.addTransceiver === 'function') {
      // Allow receiving remote video even when local camera permission is denied/unavailable
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    const inboundStream = new MediaStream();
    pc.ontrack = (event) => {
      if (!mountedRef.current) return;
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
      } else {
        inboundStream.addTrack(event.track);
        setRemoteStream(new MediaStream(inboundStream.getTracks()));
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socket?.connected) {
        socket.emit('webrtc:ice-candidate', {
          sessionId,
          candidate: event.candidate,
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!mountedRef.current) return;
      const state = pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        setCallStatus('connected');
        setCallError('');
      } else if (state === 'checking') {
        setCallStatus('connecting');
      } else if (state === 'disconnected') {
        setCallStatus('reconnecting');
      } else if (state === 'failed') {
        setCallStatus('reconnecting');
        if (isInitiator && socket?.connected) {
          pc.createOffer({ iceRestart: true })
            .then((offer) => pc.setLocalDescription(offer).then(() => offer))
            .then((offer) => {
              socket.emit('webrtc:offer', { sessionId, offer });
            })
            .catch(() => {
              if (mountedRef.current) {
                setCallStatus('error');
                setCallError('Peer connection failed. Try reconnecting the call.');
              }
            });
        }
      }
    };

    pcRef.current = pc;
    return pc;
  }, [cleanupPeerConnection, isInitiator, sessionId, socket]);

  const flushPendingCandidates = useCallback(async (pc) => {
    const queue = pendingCandidatesRef.current.splice(0);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('Failed to add buffered ICE candidate:', err);
      }
    }
  }, []);

  const createAndSendOffer = useCallback(
    async ({ forceRollback = false } = {}) => {
      if (!socket?.connected || !callActiveRef.current) return;
      const pc = pcRef.current || createPeerConnection();
      try {
        if (pc.signalingState !== 'stable') {
          if (forceRollback) {
            await pc.setLocalDescription({ type: 'rollback' });
          } else {
            return;
          }
        }
        setCallStatus((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit('webrtc:offer', { sessionId, offer: pc.localDescription });
      } catch (err) {
        console.error('Failed to create WebRTC offer:', err);
        if (mountedRef.current) {
          setCallError('Unable to initiate video call connection.');
          setCallStatus('error');
        }
      }
    },
    [createPeerConnection, sessionId, socket]
  );

  /**
   * Synchronizes a newly acquired or removed track with the active RTCPeerConnection.
   * Reuses existing senders via replaceTrack whenever possible and renegotiates if needed.
   */
  const syncTrackWithPeer = useCallback(
    async (track, kind) => {
      const pc = pcRef.current;
      if (!pc || !callActiveRef.current) return;

      const transceivers = pc.getTransceivers ? pc.getTransceivers() : [];
      const matchingTransceiver = transceivers.find(
        (t) =>
          t.sender?.track?.kind === kind ||
          t.receiver?.track?.kind === kind
      );

      if (matchingTransceiver) {
        await matchingTransceiver.sender.replaceTrack(track || null);
        const needsRenegotiation =
          track &&
          ((matchingTransceiver.direction !== 'sendrecv' &&
            matchingTransceiver.direction !== 'sendonly') ||
            matchingTransceiver.currentDirection === 'recvonly' ||
            matchingTransceiver.currentDirection === 'inactive');

        if (needsRenegotiation) {
          matchingTransceiver.direction = 'sendrecv';
          await createAndSendOffer();
        }
        return;
      }

      if (track && localStreamRef.current) {
        pc.addTrack(track, localStreamRef.current);
        await createAndSendOffer();
      }
    },
    [createAndSendOffer]
  );

  // Passively observe permission states where supported (never calls getUserMedia automatically)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
      return undefined;
    }

    let cancelled = false;
    const watchedStatuses = [];

    async function observePermission(permissionName, key) {
      try {
        const status = await navigator.permissions.query({ name: permissionName });
        if (cancelled) return;
        permissionSnapshotRef.current[key] = status.state || 'unknown';

        status.onchange = () => {
          const nextBrowserState = status.state || 'unknown';
          permissionSnapshotRef.current[key] = nextBrowserState;
          if (!mountedRef.current) return;

          if (key === 'video') {
            const current = permissionStateRef.current.cameraPermissionState;
            if (
              current === MEDIA_PERMISSION_STATES.DENIED &&
              (nextBrowserState === 'prompt' || nextBrowserState === 'granted')
            ) {
              setCameraPermission(MEDIA_PERMISSION_STATES.NOT_REQUESTED);
              setMediaError((prev) =>
                prev?.kind === 'video' || prev?.kind === 'media' ? null : prev
              );
            } else if (
              current === MEDIA_PERMISSION_STATES.GRANTED &&
              nextBrowserState === 'denied'
            ) {
              stopTracksOfKind('video');
              setCameraEnabled(false);
              setCameraPermission(MEDIA_PERMISSION_STATES.DENIED);
              syncTrackWithPeer(null, 'video').catch(() => {});
              emitMediaState(mediaStateRef.current.micEnabled, false, {
                cameraPermission: MEDIA_PERMISSION_STATES.DENIED,
              });
            }
          } else {
            const current = permissionStateRef.current.micPermissionState;
            if (
              current === MEDIA_PERMISSION_STATES.DENIED &&
              (nextBrowserState === 'prompt' || nextBrowserState === 'granted')
            ) {
              setMicPermission(MEDIA_PERMISSION_STATES.NOT_REQUESTED);
              setMediaError((prev) =>
                prev?.kind === 'audio' || prev?.kind === 'media' ? null : prev
              );
            } else if (
              current === MEDIA_PERMISSION_STATES.GRANTED &&
              nextBrowserState === 'denied'
            ) {
              stopTracksOfKind('audio');
              setMicEnabled(false);
              setMicPermission(MEDIA_PERMISSION_STATES.DENIED);
              syncTrackWithPeer(null, 'audio').catch(() => {});
              emitMediaState(false, mediaStateRef.current.cameraEnabled, {
                micPermission: MEDIA_PERMISSION_STATES.DENIED,
              });
            }
          }
        };

        watchedStatuses.push(status);
      } catch {
        permissionSnapshotRef.current[key] = 'unknown';
      }
    }

    observePermission('camera', 'video');
    observePermission('microphone', 'audio');

    return () => {
      cancelled = true;
      watchedStatuses.forEach((status) => {
        status.onchange = null;
      });
    };
  }, [
    emitMediaState,
    setCameraPermission,
    setMicPermission,
    stopTracksOfKind,
    syncTrackWithPeer,
  ]);

  // Listen to WebRTC signaling events over Socket.IO (stable listener lifecycle)
  useEffect(() => {
    if (!socket || !sessionId) return undefined;

    const handleReady = () => {
      if (!callActiveRef.current) return;
      const { micEnabled: m, cameraEnabled: c } = mediaStateRef.current;
      emitMediaState(m, c);
      if (isInitiator) {
        createAndSendOffer({ forceRollback: true });
      }
    };

    const handleOffer = async ({ offer }) => {
      if (!callActiveRef.current || !offer) return;
      try {
        setCallStatus((prev) => (prev === 'connected' ? 'connected' : 'connecting'));
        const pc = pcRef.current || createPeerConnection();
        if (pc.signalingState !== 'stable') {
          await Promise.all([
            pc.setLocalDescription({ type: 'rollback' }),
            pc.setRemoteDescription(new RTCSessionDescription(offer)),
          ]);
        } else {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
        }
        await flushPendingCandidates(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc:answer', { sessionId, answer: pc.localDescription });
        const { micEnabled: m, cameraEnabled: c } = mediaStateRef.current;
        emitMediaState(m, c);
      } catch (err) {
        console.error('Error handling WebRTC offer:', err);
        if (mountedRef.current) {
          setCallStatus('error');
          setCallError('Failed to answer incoming call.');
        }
      }
    };

    const handleAnswer = async ({ answer }) => {
      const pc = pcRef.current;
      if (!pc || !answer) return;
      try {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          await flushPendingCandidates(pc);
        }
      } catch (err) {
        console.error('Error applying WebRTC answer:', err);
      }
    };

    const handleIceCandidate = async ({ candidate }) => {
      if (!candidate) return;
      const pc = pcRef.current;
      if (!pc || !pc.remoteDescription) {
        pendingCandidatesRef.current.push(candidate);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('ICE candidate error:', err);
      }
    };

    const handleMediaState = ({
      micEnabled: m,
      cameraEnabled: c,
      micPermission,
      cameraPermission,
    }) => {
      if (mountedRef.current) {
        setRemoteMediaState((prev) => ({
          micEnabled: Boolean(m),
          cameraEnabled: Boolean(c),
          micPermission: isValidMediaPermissionState(micPermission)
            ? micPermission
            : m
              ? MEDIA_PERMISSION_STATES.GRANTED
              : prev.micPermission,
          cameraPermission: isValidMediaPermissionState(cameraPermission)
            ? cameraPermission
            : c
              ? MEDIA_PERMISSION_STATES.GRANTED
              : prev.cameraPermission,
        }));
      }
    };

    const handleHangup = () => {
      cleanupPeerConnection();
      if (!mountedRef.current) return;
      setRemoteMediaState(INITIAL_REMOTE_MEDIA_STATE);
      if (callActiveRef.current) {
        setCallStatus('connecting');
      } else {
        setCallStatus('ended');
      }
    };

    const handlePeerDisconnected = () => {
      cleanupPeerConnection();
      if (mountedRef.current) {
        setRemoteMediaState(INITIAL_REMOTE_MEDIA_STATE);
        if (callActiveRef.current) {
          setCallStatus('reconnecting');
        }
      }
    };

    socket.on('webrtc:ready', handleReady);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIceCandidate);
    socket.on('webrtc:media-state', handleMediaState);
    socket.on('webrtc:hangup', handleHangup);
    socket.on('webrtc:peer-disconnected', handlePeerDisconnected);

    return () => {
      socket.off('webrtc:ready', handleReady);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIceCandidate);
      socket.off('webrtc:media-state', handleMediaState);
      socket.off('webrtc:hangup', handleHangup);
      socket.off('webrtc:peer-disconnected', handlePeerDisconnected);
    };
  }, [
    socket,
    sessionId,
    isInitiator,
    emitMediaState,
    createPeerConnection,
    createAndSendOffer,
    flushPendingCandidates,
    cleanupPeerConnection,
  ]);

  const attachTrackToLocalStream = useCallback((track, kind) => {
    const current = localStreamRef.current;
    const prevSameKind = current
      ? kind === 'audio'
        ? current.getAudioTracks()
        : current.getVideoTracks()
      : [];
    prevSameKind.forEach((oldTrack) => {
      if (oldTrack !== track) {
        oldTrack.onended = null;
        oldTrack.stop();
      }
    });

    const otherAudio = kind === 'audio' ? [track] : getLiveTracks(current, 'audio');
    const otherVideo = kind === 'video' ? [track] : getLiveTracks(current, 'video');
    const nextStream = buildCombinedStream(otherAudio, otherVideo);
    localStreamRef.current = nextStream;

    if (mountedRef.current) {
      setLocalStream(nextStream);
    }
    return nextStream;
  }, []);

  const bindTrackEndedHandler = useCallback(
    (track, kind) => {
      track.onended = async () => {
        if (!mountedRef.current) return;
        stopTracksOfKind(kind);

        const permState = await queryMediaPermissionState(kind);
        const devices = await inspectAvailableMediaDevices();
        const hasDevice = kind === 'video' ? devices.hasVideoInput : devices.hasAudioInput;

        let nextPerm =
          kind === 'video'
            ? permissionStateRef.current.cameraPermissionState
            : permissionStateRef.current.micPermissionState;

        if (permState === 'denied') {
          nextPerm = MEDIA_PERMISSION_STATES.DENIED;
        } else if (devices.known && !hasDevice) {
          nextPerm = MEDIA_PERMISSION_STATES.UNAVAILABLE;
        }

        if (!mountedRef.current) return;

        if (kind === 'video') {
          setCameraEnabled(false);
          setCameraPermission(nextPerm);
          syncTrackWithPeer(null, 'video').catch(() => {});
          emitMediaState(mediaStateRef.current.micEnabled, false, {
            cameraPermission: nextPerm,
          });
        } else {
          setMicEnabled(false);
          setMicPermission(nextPerm);
          syncTrackWithPeer(null, 'audio').catch(() => {});
          emitMediaState(false, mediaStateRef.current.cameraEnabled, {
            micPermission: nextPerm,
          });
        }
      };
    },
    [
      emitMediaState,
      setCameraPermission,
      setMicPermission,
      stopTracksOfKind,
      syncTrackWithPeer,
    ]
  );

  /**
   * Acquires a single media track ('video' or 'audio') directly inside a user gesture,
   * preserving any already-active track of the other kind.
   */
  const requestTrackPermission = useCallback(
    async (kind) => {
      const setPerm = kind === 'video' ? setCameraPermission : setMicPermission;
      setPerm(MEDIA_PERMISSION_STATES.REQUESTING);

      const env = checkMediaEnvironment();
      if (!env.supported) {
        const classified = await classifyMediaError(null, kind);
        setPerm(classified.permissionState);
        if (mountedRef.current) {
          setMediaError({ kind, ...classified });
          emitMediaState(
            mediaStateRef.current.micEnabled,
            mediaStateRef.current.cameraEnabled
          );
        }
        return null;
      }

      // Snapshot prior state synchronously before calling getUserMedia()
      const priorStates = { ...permissionSnapshotRef.current };
      const constraints = kind === 'video' ? { video: true } : { audio: true };
      const requestEpoch = mediaEpochRef.current;

      try {
        const acquired = await navigator.mediaDevices.getUserMedia(constraints);
        permissionSnapshotRef.current[kind] = 'granted';

        const track =
          kind === 'video' ? acquired.getVideoTracks()[0] : acquired.getAudioTracks()[0];

        if (!track) {
          throw Object.assign(new Error('No track returned'), { name: 'NotFoundError' });
        }

        if (!mountedRef.current || mediaEpochRef.current !== requestEpoch) {
          acquired.getTracks().forEach((t) => t.stop());
          return null;
        }

        bindTrackEndedHandler(track, kind);
        attachTrackToLocalStream(track, kind);
        setPerm(MEDIA_PERMISSION_STATES.GRANTED);

        if (kind === 'video') {
          setCameraEnabled(true);
          emitMediaState(mediaStateRef.current.micEnabled, true, {
            cameraPermission: MEDIA_PERMISSION_STATES.GRANTED,
          });
        } else {
          setMicEnabled(true);
          emitMediaState(true, mediaStateRef.current.cameraEnabled, {
            micPermission: MEDIA_PERMISSION_STATES.GRANTED,
          });
        }

        setMediaError((prev) => (prev?.kind === kind || prev?.kind === 'media' ? null : prev));
        setCallError('');

        await syncTrackWithPeer(track, kind);
        return track;
      } catch (err) {
        const classified = await classifyMediaError(err, kind, { priorStates });
        if (classified.permanentlyBlocked) {
          permissionSnapshotRef.current[kind] = 'denied';
        }
        setPerm(classified.permissionState);
        if (mountedRef.current) {
          setMediaError({ kind, ...classified });
          emitMediaState(
            kind === 'audio' ? false : mediaStateRef.current.micEnabled,
            kind === 'video' ? false : mediaStateRef.current.cameraEnabled
          );
        }
        return null;
      }
    },
    [
      attachTrackToLocalStream,
      bindTrackEndedHandler,
      emitMediaState,
      setCameraPermission,
      setMicPermission,
      syncTrackWithPeer,
    ]
  );

  /**
   * Acquires both audio and video tracks synchronously on user gesture, falling back
   * gracefully if one device is missing/busy/denied so the working track still activates.
   */
  const acquireCombinedOrFallbackMedia = useCallback(async () => {
    const priorStates = { ...permissionSnapshotRef.current };
    const requestEpoch = mediaEpochRef.current;
    setRequestingMic(true);
    setRequestingCamera(true);
    setMicPermission(MEDIA_PERMISSION_STATES.REQUESTING);
    setCameraPermission(MEDIA_PERMISSION_STATES.REQUESTING);
    emitMediaState(mediaStateRef.current.micEnabled, mediaStateRef.current.cameraEnabled);

    try {
      const combined = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true,
      });

      permissionSnapshotRef.current = { video: 'granted', audio: 'granted' };

      if (!mountedRef.current || mediaEpochRef.current !== requestEpoch) {
        combined.getTracks().forEach((t) => t.stop());
        return { audioTrack: null, videoTrack: null };
      }

      const aTrack = combined.getAudioTracks()[0] || null;
      const vTrack = combined.getVideoTracks()[0] || null;

      if (aTrack) {
        bindTrackEndedHandler(aTrack, 'audio');
        attachTrackToLocalStream(aTrack, 'audio');
        setMicEnabled(true);
        setMicPermission(MEDIA_PERMISSION_STATES.GRANTED);
      } else {
        setMicPermission(MEDIA_PERMISSION_STATES.UNAVAILABLE);
      }

      if (vTrack) {
        bindTrackEndedHandler(vTrack, 'video');
        attachTrackToLocalStream(vTrack, 'video');
        setCameraEnabled(true);
        setCameraPermission(MEDIA_PERMISSION_STATES.GRANTED);
      } else {
        setCameraPermission(MEDIA_PERMISSION_STATES.UNAVAILABLE);
      }

      setMediaError(null);
      return { audioTrack: aTrack, videoTrack: vTrack };
    } catch (combinedErr) {
      const errName = combinedErr?.name || '';
      let audioTrack = null;
      let videoTrack = null;

      if (HARDWARE_FALLBACK_ERRORS.has(errName)) {
        audioTrack = await requestTrackPermission('audio');
        videoTrack = await requestTrackPermission('video');
      } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        const afterStates = await getMediaPermissionSnapshot();
        const audioOnlyViable = afterStates.audio !== 'denied' && afterStates.video === 'denied';
        const videoOnlyViable = afterStates.video !== 'denied' && afterStates.audio === 'denied';

        if (audioOnlyViable) {
          audioTrack = await requestTrackPermission('audio');
          const camNotice = await classifyMediaError(combinedErr, 'video', { priorStates });
          setCameraPermission(camNotice.permissionState);
          if (mountedRef.current) {
            setMediaError({ kind: 'video', ...camNotice });
          }
        } else if (videoOnlyViable) {
          videoTrack = await requestTrackPermission('video');
          const micNotice = await classifyMediaError(combinedErr, 'audio', { priorStates });
          setMicPermission(micNotice.permissionState);
          if (mountedRef.current) {
            setMediaError({ kind: 'audio', ...micNotice });
          }
        }
      }

      if (!audioTrack && !videoTrack) {
        const classified = await classifyMediaError(combinedErr, 'media', { priorStates });
        if (classified.permanentlyBlocked) {
          permissionSnapshotRef.current = { video: 'denied', audio: 'denied' };
        }
        setMicPermission(classified.permissionState);
        setCameraPermission(classified.permissionState);
        if (mountedRef.current) {
          setMediaError({ kind: 'media', ...classified });
          emitMediaState(false, false);
        }
      }

      return { audioTrack, videoTrack };
    } finally {
      if (mountedRef.current) {
        setRequestingMic(false);
        setRequestingCamera(false);
      }
    }
  }, [
    attachTrackToLocalStream,
    bindTrackEndedHandler,
    emitMediaState,
    requestTrackPermission,
    setCameraPermission,
    setMicPermission,
  ]);

  const toggleCamera = useCallback(async () => {
    if (requestingCamera) return;

    const liveVideo = getLiveTracks(localStreamRef.current, 'video');
    if (cameraEnabled && liveVideo.length > 0) {
      // Turn camera off cleanly without touching microphone
      stopTracksOfKind('video');
      setCameraEnabled(false);
      await syncTrackWithPeer(null, 'video');
      emitMediaState(mediaStateRef.current.micEnabled, false);
      return;
    }

    if (!hasMediaConsentRef.current) {
      pendingConsentActionRef.current = 'toggleCamera';
      setConsentPromptOpen(true);
      return;
    }

    setRequestingCamera(true);
    try {
      await requestTrackPermission('video');
    } finally {
      if (mountedRef.current) setRequestingCamera(false);
    }
  }, [
    cameraEnabled,
    emitMediaState,
    requestTrackPermission,
    requestingCamera,
    stopTracksOfKind,
    syncTrackWithPeer,
  ]);

  const toggleMic = useCallback(async () => {
    if (requestingMic) return;

    const liveAudio = getLiveTracks(localStreamRef.current, 'audio');
    if (liveAudio.length > 0) {
      // Instant mute/unmute preserving existing audio track and camera state
      const nextMic = !micEnabled;
      liveAudio.forEach((track) => {
        track.enabled = nextMic;
      });
      setMicEnabled(nextMic);
      if (nextMic) {
        setMediaError((prev) => (prev?.kind === 'audio' ? null : prev));
      }
      emitMediaState(nextMic, mediaStateRef.current.cameraEnabled);
      return;
    }

    if (!hasMediaConsentRef.current) {
      pendingConsentActionRef.current = 'toggleMic';
      setConsentPromptOpen(true);
      return;
    }

    // No live audio track yet — request microphone permission immediately
    setRequestingMic(true);
    try {
      await requestTrackPermission('audio');
    } finally {
      if (mountedRef.current) setRequestingMic(false);
    }
  }, [emitMediaState, micEnabled, requestTrackPermission, requestingMic]);

  const startCall = useCallback(
    async ({ skipMediaAcquire = false } = {}) => {
      if (!skipMediaAcquire && !hasMediaConsentRef.current) {
        const existingAudio = getLiveTracks(localStreamRef.current, 'audio');
        const existingVideo = getLiveTracks(localStreamRef.current, 'video');
        if (existingAudio.length === 0 && existingVideo.length === 0) {
          pendingConsentActionRef.current = 'startCall';
          setConsentPromptOpen(true);
          return;
        }
      }

      setCallError('');
      setMediaError(null);

      const env = checkMediaEnvironment();
      if (!env.supported) {
        const classified = await classifyMediaError(null, 'media');
        setMicPermission(classified.permissionState);
        setCameraPermission(classified.permissionState);
        if (mountedRef.current) {
          setMediaError({ kind: 'media', ...classified });
        }
        if (typeof RTCPeerConnection === 'undefined') {
          if (mountedRef.current) {
            setCallStatus('error');
            setCallError(classified.message);
          }
          return;
        }
      } else if (!skipMediaAcquire) {
        const existingAudio = getLiveTracks(localStreamRef.current, 'audio');
        const existingVideo = getLiveTracks(localStreamRef.current, 'video');

        if (existingAudio.length === 0 && existingVideo.length === 0) {
          await acquireCombinedOrFallbackMedia();
        } else {
          if (
            existingAudio.length === 0 &&
            permissionStateRef.current.micPermissionState !== MEDIA_PERMISSION_STATES.GRANTED
          ) {
            setRequestingMic(true);
            try {
              await requestTrackPermission('audio');
            } finally {
              if (mountedRef.current) setRequestingMic(false);
            }
          }
          if (
            existingVideo.length === 0 &&
            permissionStateRef.current.cameraPermissionState !== MEDIA_PERMISSION_STATES.GRANTED
          ) {
            setRequestingCamera(true);
            try {
              await requestTrackPermission('video');
            } finally {
              if (mountedRef.current) setRequestingCamera(false);
            }
          }
        }
      }

      if (!mountedRef.current) return;

      const existingAudio = getLiveTracks(localStreamRef.current, 'audio');
      const existingVideo = getLiveTracks(localStreamRef.current, 'video');

      callActiveRef.current = true;
      setCallDurationSeconds(0);
      setCallStatus('connecting');

      createPeerConnection();

      const activeMic = existingAudio.some((t) => t.enabled);
      const activeCam = existingVideo.length > 0;
      setMicEnabled(activeMic);
      setCameraEnabled(activeCam);
      emitMediaState(activeMic, activeCam);

      if (socket?.connected) {
        socket.emit('webrtc:ready', { sessionId });
        if (isInitiator) {
          await createAndSendOffer();
        }
      }
    },
    [
      acquireCombinedOrFallbackMedia,
      createAndSendOffer,
      createPeerConnection,
      emitMediaState,
      isInitiator,
      requestTrackPermission,
      sessionId,
      setCameraPermission,
      setMicPermission,
      socket,
    ]
  );

  const confirmMediaConsent = useCallback(
    async ({ camera = false, microphone = false } = {}) => {
      const pendingAction = pendingConsentActionRef.current;
      pendingConsentActionRef.current = null;
      hasMediaConsentRef.current = true;
      setHasMediaConsent(true);
      setConsentPromptOpen(false);
      writeStoredConsent(sessionId, profile?.id);

      if (camera && microphone) {
        const { audioTrack, videoTrack } = await acquireCombinedOrFallbackMedia();
        if (callActiveRef.current) {
          if (audioTrack) {
            await syncTrackWithPeer(audioTrack, 'audio');
          }
          if (videoTrack) {
            await syncTrackWithPeer(videoTrack, 'video');
          }
        }
        emitMediaState(Boolean(audioTrack), Boolean(videoTrack));
      } else if (camera) {
        await toggleCamera();
      } else if (microphone) {
        await toggleMic();
      }

      if (pendingAction === 'startCall' && !callActiveRef.current && mountedRef.current) {
        await startCall({ skipMediaAcquire: true });
      }
    },
    [
      acquireCombinedOrFallbackMedia,
      emitMediaState,
      profile?.id,
      sessionId,
      startCall,
      syncTrackWithPeer,
      toggleCamera,
      toggleMic,
    ]
  );

  const dismissMediaConsent = useCallback(() => {
    pendingConsentActionRef.current = null;
    setConsentPromptOpen(false);
  }, []);

  const retryFailedMedia = useCallback(
    async (overrideKind) => {
      const kind = overrideKind || mediaError?.kind || 'media';
      setMediaError(null);
      setCallError('');

      if (kind === 'video') {
        await toggleCamera();
        return;
      }
      if (kind === 'audio') {
        await toggleMic();
        return;
      }

      if (callActiveRef.current) {
        const { audioTrack, videoTrack } = await acquireCombinedOrFallbackMedia();
        if (audioTrack) {
          await syncTrackWithPeer(audioTrack, 'audio');
        }
        if (videoTrack) {
          await syncTrackWithPeer(videoTrack, 'video');
        }
        return;
      }

      await startCall();
    },
    [
      acquireCombinedOrFallbackMedia,
      mediaError?.kind,
      startCall,
      syncTrackWithPeer,
      toggleCamera,
      toggleMic,
    ]
  );

  const clearMediaError = useCallback(() => {
    setMediaError(null);
    setCallError('');
  }, []);

  const endCall = useCallback(() => {
    const wasActive = callActiveRef.current;
    mediaEpochRef.current += 1;
    callActiveRef.current = false;
    pendingConsentActionRef.current = null;
    if (wasActive && socket?.connected) {
      socket.emit('webrtc:hangup', { sessionId });
    }
    cleanupPeerConnection();
    stopLocalMedia();
    if (mountedRef.current) {
      setConsentPromptOpen(false);
      setRemoteMediaState(INITIAL_REMOTE_MEDIA_STATE);
      setCallStatus(wasActive ? 'ended' : 'idle');
      setCallDurationSeconds(0);
      setMediaError(null);
      setCallError('');
    }
  }, [cleanupPeerConnection, sessionId, socket, stopLocalMedia]);

  const reconnectCall = useCallback(async () => {
    if (!callActiveRef.current) {
      await startCall();
      return;
    }
    createPeerConnection();
    if (socket?.connected) {
      socket.emit('webrtc:ready', { sessionId });
      if (isInitiator) {
        await createAndSendOffer({ forceRollback: true });
      }
    }
  }, [createAndSendOffer, createPeerConnection, isInitiator, sessionId, socket, startCall]);

  const socketRef = useRef(socket);
  socketRef.current = socket;
  const sessionIdRef = useRef(sessionId);
  sessionIdRef.current = sessionId;

  useEffect(() => {
    return () => {
      mediaEpochRef.current += 1;
      if (callActiveRef.current && socketRef.current?.connected && sessionIdRef.current) {
        socketRef.current.emit('webrtc:hangup', { sessionId: sessionIdRef.current });
      }
      callActiveRef.current = false;
      cleanupPeerConnection();
      stopLocalMedia();
    };
  }, [cleanupPeerConnection, stopLocalMedia]);

  return {
    callStatus,
    callError,
    mediaError,
    localStream,
    remoteStream,
    micEnabled,
    cameraEnabled,
    micPermissionState,
    cameraPermissionState,
    requestingMic,
    requestingCamera,
    remoteMediaState,
    callDurationSeconds,
    hasMediaConsent,
    consentPromptOpen,
    startCall,
    endCall,
    toggleMic,
    toggleCamera,
    confirmMediaConsent,
    dismissMediaConsent,
    retryFailedMedia,
    clearMediaError,
    reconnectCall,
  };
}
