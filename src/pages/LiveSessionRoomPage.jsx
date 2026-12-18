import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Code2,
  Copy,
  History,
  LogOut,
  Play,
  RefreshCw,
  Square,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { upsertSessionInCache } from '@/hooks/useDashboardSessions.js';
import { getValidPreviousRoute } from '@/lib/routeHistory.js';
import { StatusIndicator } from '@/components/layout/StatusIndicator.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { CollaborativeEditor } from '@/components/room/CollaborativeEditor.jsx';
import { VideoCallPanel } from '@/components/room/VideoCallPanel.jsx';
import { ChatPanel } from '@/components/room/ChatPanel.jsx';
import { Button } from '@/components/ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/overlays.jsx';
import { useYjsEditor } from '@/hooks/useYjsEditor.js';
import { useSocketChat } from '@/hooks/useSocketChat.js';
import { useWebRTC } from '@/hooks/useWebRTC.js';
import { apiRequest } from '@/lib/api.js';
import {
  EDITOR_LANGUAGES,
  getEditorLanguage,
  getEditorLanguageLabel,
} from '@/lib/editorLanguages.js';
import { formatDateTime } from '@/lib/utils.js';

export default function LiveSessionRoomPage() {
  const { id: sessionId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const [session, setSession] = useState(null);
  const [initialDocText, setInitialDocText] = useState('');
  const [loading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState('');
  const [snapshots, setSnapshots] = useState([]);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [startingSession, setStartingSession] = useState(false);
  const [endingSession, setEndingSession] = useState(false);
  const [leavingCompletedRoom, setLeavingCompletedRoom] = useState(false);
  const [mobileTab, setMobileTab] = useState('editor'); // editor | video | chat
  const wasNonCompletedRef = React.useRef(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setAccessError('');
    try {
      const data = await apiRequest(`/api/sessions/${sessionId}`);
      setSession(data.session);
      setInitialDocText(data.document?.plain_text || '');
    } catch (err) {
      setAccessError(err.message || 'You do not have permission to access this session.');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    window.scrollTo(0, 0);
    loadSession();
  }, [loadSession]);

  const {
    syncStatus,
    isInitialSynced,
    isSessionCompleted,
    activeEditorsCount,
    sharedLanguage,
    setSharedLanguage,
    attachBinding,
    getCurrentCode,
    reconnect,
    disconnect: disconnectYjs,
  } = useYjsEditor({
    documentKey: session?.document_key,
    profile,
    enabled: Boolean(session?.document_key),
  });

  const {
    socket,
    socketConnected,
    participants,
    messages,
    loadingHistory,
    typingUser,
    sendMessage,
    emitTyping,
    disconnectSocket,
  } = useSocketChat({
    sessionId: session?.id || null,
    userId: profile?.id || null,
    onLanguageChanged: ({ language, changedBy, changedByUserId }) => {
      setSession((prev) => (prev ? { ...prev, language } : prev));
      if (!changedByUserId || changedByUserId !== profile?.id) {
        const langLabel = getEditorLanguageLabel(language);
        toast.info(
          changedBy
            ? `${changedBy} switched language to ${langLabel}.`
            : `Language switched to ${langLabel}.`
        );
      }
    },
    onStatusChanged: ({ status, session: updatedSession, ended_at }) => {
      if (updatedSession) {
        upsertSessionInCache(updatedSession);
        setSession(updatedSession);
      } else {
        setSession((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            status,
            ended_at:
              ended_at ||
              prev.ended_at ||
              (status === 'completed' ? new Date().toISOString() : null),
          };
          upsertSessionInCache(next);
          return next;
        });
      }
      if (status === 'completed') {
        toast.info('This mentorship session has been completed.');
      } else {
        toast.info(`Session status updated: ${status}`);
      }
    },
    onSessionUpdated: ({ session: updatedSession }) => {
      if (updatedSession) {
        upsertSessionInCache(updatedSession);
        setSession(updatedSession);
      }
    },
  });

  const webrtc = useWebRTC({
    socket,
    sessionId: session?.id || null,
    profile,
  });

  const isMentor = Boolean(profile?.id && session?.mentor_id && profile.id === session.mentor_id);
  const dashboardPath =
    profile?.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard';

  const remoteParticipant = isMentor ? session?.student : session?.mentor;
  const remoteOnline = remoteParticipant
    ? participants.some((p) => p.userId === remoteParticipant.id)
    : false;

  const isCompleted = session?.status === 'completed' || isSessionCompleted;
  const isReadOnly = isCompleted;
  if (session && session.status !== 'completed' && !isSessionCompleted) {
    wasNonCompletedRef.current = true;
  }
  const isArchiveReview = Boolean(location.state?.reviewArchive && !wasNonCompletedRef.current);
  const showStudentCompletionScreen = Boolean(
    session && profile && !isMentor && isCompleted && !isArchiveReview
  );
  const activeLanguage = sharedLanguage || session?.language || 'javascript';
  const activeLanguageInfo = getEditorLanguage(activeLanguage);

  const handleLanguageChange = async (nextLang) => {
    if (!session || isReadOnly || nextLang === activeLanguageInfo.id) return;
    const prevLang = activeLanguageInfo.id;
    setSharedLanguage(nextLang);
    setSession((prev) => (prev ? { ...prev, language: nextLang } : prev));
    try {
      await apiRequest(`/api/sessions/${session.id}/language`, {
        method: 'PATCH',
        body: JSON.stringify({ language: nextLang }),
      });
    } catch (err) {
      setSharedLanguage(prevLang);
      setSession((prev) => (prev ? { ...prev, language: prevLang } : prev));
      toast.error(err.message || 'Failed to change language.');
    }
  };

  const handleSaveSnapshot = async () => {
    if (!session) return;
    setSavingSnapshot(true);
    try {
      const code = getCurrentCode();
      const res = await apiRequest(`/api/sessions/${session.id}/snapshots`, {
        method: 'POST',
        body: JSON.stringify({
          code,
          language: activeLanguageInfo.id,
          label: `Snapshot (${activeLanguageInfo.label})`,
        }),
      });
      setSnapshots((prev) => [res.snapshot, ...prev]);
      toast.success('Code snapshot saved to session history.');
    } catch (err) {
      toast.error(err.message || 'Failed to save snapshot.');
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleOpenSnapshots = async () => {
    setSnapshotsOpen(true);
    try {
      const res = await apiRequest(`/api/sessions/${session.id}/snapshots`);
      setSnapshots(res.snapshots || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load snapshots.');
    }
  };

  const handleStartSession = async () => {
    if (!session || startingSession || session.status !== 'pending') return;
    setStartingSession(true);
    try {
      const res = await apiRequest(`/api/sessions/${session.id}/start`, { method: 'POST' });
      upsertSessionInCache(res.session);
      setSession(res.session);
      toast.success('Session is now active.');
    } catch (err) {
      toast.error(err.message || 'Failed to start session.');
    } finally {
      setStartingSession(false);
    }
  };

  const handleEndSession = async () => {
    if (!session || endingSession) return;
    setEndingSession(true);
    try {
      webrtc.endCall();
      const res = await apiRequest(`/api/sessions/${session.id}/end`, { method: 'POST' });
      if (res?.session) {
        upsertSessionInCache(res.session);
        setSession(res.session);
      }
      setEndConfirmOpen(false);
      disconnectYjs();
      disconnectSocket();
      toast.success('Session ended and final snapshot saved.');
      navigate('/mentor/dashboard', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Failed to end session.');
    } finally {
      setEndingSession(false);
    }
  };

  const handleLeaveCompletedSession = () => {
    if (leavingCompletedRoom) return;
    setLeavingCompletedRoom(true);
    if (session) {
      upsertSessionInCache({
        ...session,
        status: 'completed',
        ended_at: session.ended_at || new Date().toISOString(),
      });
    }
    webrtc.endCall();
    disconnectYjs();
    disconnectSocket();
    navigate('/student/dashboard', { replace: true });
  };

  const isCallActive =
    webrtc.callStatus === 'connecting' ||
    webrtc.callStatus === 'connected' ||
    webrtc.callStatus === 'reconnecting';

  useEffect(() => {
    if (isSessionCompleted && session && session.status !== 'completed') {
      const updated = {
        ...session,
        status: 'completed',
        ended_at: session.ended_at || new Date().toISOString(),
      };
      upsertSessionInCache(updated);
      setSession(updated);
    }
  }, [isSessionCompleted, session]);

  useEffect(() => {
    if (isCompleted && (isCallActive || webrtc.localStream)) {
      webrtc.endCall();
    }
  }, [isCompleted, isCallActive, webrtc.localStream, webrtc.endCall]);

  const handleRequestLeaveRoom = () => {
    if (isCompleted && !isCallActive && !webrtc.localStream) {
      const prevRoute = getValidPreviousRoute({
        currentPathname: location.pathname,
        isAuthenticated: true,
        role: profile?.role || null,
        ignorePrefixes: ['/sessions/new', '/join'],
      });
      if (prevRoute) {
        navigate(-1);
      } else {
        navigate(dashboardPath);
      }
      return;
    }
    setLeaveConfirmOpen(true);
  };

  const handleConfirmLeaveRoom = () => {
    setLeaveConfirmOpen(false);
    webrtc.endCall();
    disconnectYjs();
    disconnectSocket();
    navigate(dashboardPath);
  };

  const handleCopyInvite = async () => {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/join/${session.join_token}`);
      toast.success('Invite link copied.');
    } catch {
      toast.error('Unable to copy link.');
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen flex-col bg-background-secondary p-4 sm:p-6">
        <div className="h-14 animate-pulse rounded-2xl border border-border bg-card" />
        <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 animate-pulse rounded-2xl border border-border bg-card" />
          <div className="lg:col-span-4 animate-pulse rounded-2xl border border-border bg-card" />
        </div>
      </div>
    );
  }

  if (accessError || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-pastel-hero px-6 text-center text-foreground">
        <div className="max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
          <h1 className="font-display text-xl font-bold text-foreground">
            Session Access Unavailable
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {accessError || 'This session could not be loaded.'}
          </p>
          <Button className="mt-5" onClick={() => navigate(dashboardPath)}>
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  if (showStudentCompletionScreen) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background-secondary px-4 py-10 text-foreground">
        <div
          role="region"
          aria-labelledby="session-completed-heading"
          className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-[0_12px_32px_rgba(8,8,8,0.06)] dark:shadow-none"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-border bg-secondary">
            <CheckCircle2 className="h-6 w-6 text-[#15803D] dark:text-[#34D399]" aria-hidden="true" />
          </div>

          <div className="mt-4 flex justify-center">
            <span className="inline-flex items-center rounded-full border border-border bg-secondary px-3 py-1">
              <StatusIndicator status="completed" labelOverride="Session Completed" />
            </span>
          </div>

          <h1
            id="session-completed-heading"
            className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground"
          >
            Thank You for Attending!
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Your mentorship session has been successfully completed. We hope you had a great
            learning experience.
          </p>

          <div className="mt-6 rounded-xl border border-border bg-secondary/70 px-4 py-3 text-left text-xs text-muted-foreground">
            <p className="truncate font-medium text-foreground">{session.title}</p>
            <p className="mt-1 truncate">
              Mentor: {session.mentor?.full_name || 'Mentor'} · {activeLanguageInfo.label}
            </p>
          </div>

          <Button
            size="lg"
            className="mt-6 w-full"
            onClick={handleLeaveCompletedSession}
            disabled={leavingCompletedRoom}
          >
            <LogOut className="h-4 w-4" />
            <span>
              {leavingCompletedRoom
                ? 'Returning to Dashboard...'
                : 'Leave Session & Return to Dashboard'}
            </span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-x-clip bg-background-secondary text-foreground">
      {/* Top IDE Session Toolbar */}
      <header className="sticky top-0 z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-3 sm:px-5 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRequestLeaveRoom}
            aria-label={
              session.status === 'completed'
                ? 'Back to previous screen'
                : 'Leave session room and return to dashboard'
            }
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">
              {session.status === 'completed' ? 'Back' : 'Leave Room'}
            </span>
          </Button>

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate font-display text-sm font-semibold text-foreground sm:text-base">
                {session.title}
              </h1>
              <StatusIndicator status={session.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="hidden md:inline font-medium text-foreground">
                1-on-1 Mentorship Platform
              </span>
              <span className="hidden md:inline" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-foreground" />
                <span>
                  Mentor: {session.mentor?.full_name || 'Mentor'} · Student:{' '}
                  {session.student ? session.student.full_name : 'Waiting'}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  remoteOnline
                    ? 'font-medium text-[#15803D] dark:text-[#34D399]'
                    : 'text-muted-foreground'
                }
              >
                {remoteParticipant
                  ? remoteOnline
                    ? `${remoteParticipant.full_name} online`
                    : `${remoteParticipant.full_name} offline`
                  : 'Invite pending'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Yjs Sync Status */}
          <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary px-2.5 py-1.5">
            <StatusIndicator
              status={syncStatus}
              labelOverride={
                syncStatus === 'connected'
                  ? `Yjs Synced (${activeEditorsCount})`
                  : undefined
              }
            />
            {(syncStatus === 'disconnected' || syncStatus === 'error') && (
              <button
                type="button"
                onClick={reconnect}
                className="text-xs font-medium text-foreground hover:underline cursor-pointer"
                title="Reconnect editor sync"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Language Selector */}
          <Select
            value={activeLanguageInfo.id}
            onValueChange={handleLanguageChange}
            disabled={isReadOnly}
          >
            <SelectTrigger
              className="h-9 w-36 sm:w-40 text-xs"
              aria-label="Select programming language"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EDITOR_LANGUAGES.map((lang) => (
                <SelectItem key={lang.id} value={lang.id} className="text-xs">
                  {lang.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            size="sm"
            variant="outline"
            onClick={handleSaveSnapshot}
            disabled={savingSnapshot}
          >
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden md:inline">
              {savingSnapshot ? 'Saving...' : 'Save Snapshot'}
            </span>
          </Button>

          <Button size="sm" variant="outline" onClick={handleOpenSnapshots}>
            <History className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Snapshots</span>
          </Button>

          {isMentor && session.status !== 'completed' && (
            <>
              <Button size="sm" variant="outline" onClick={handleCopyInvite}>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Copy Link</span>
              </Button>
              {session.status === 'pending' ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleStartSession}
                  disabled={startingSession}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{startingSession ? 'Starting...' : 'Start Session'}</span>
                </Button>
              ) : (
                <Button size="sm" variant="destructive" onClick={() => setEndConfirmOpen(true)}>
                  <Square className="h-3.5 w-3.5" />
                  <span>End Session</span>
                </Button>
              )}
            </>
          )}

          <ThemeToggle />
        </div>
      </header>

      {/* Mobile & Tablet Tab Switcher */}
      <div className="flex shrink-0 gap-1 border-b border-border bg-card px-3 py-1.5 lg:hidden">
        {[
          { key: 'editor', label: 'Code Editor' },
          { key: 'video', label: 'Video Call' },
          { key: 'chat', label: `Chat (${messages.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setMobileTab(tab.key)}
            className={`flex-1 rounded-lg py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
              mobileTab === tab.key
                ? 'bg-primary text-primary-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Split IDE Workspace */}
      <div className="grid min-h-0 flex-1 gap-3.5 overflow-hidden p-3.5 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)]">
        {/* Left: Collaborative Monaco + Yjs Editor */}
        <section
          className={`min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none lg:col-span-8 lg:flex ${
            mobileTab === 'editor' ? 'flex' : 'hidden'
          }`}
        >
          <div className="flex items-center justify-between border-b border-border bg-secondary px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Code2 className="h-3.5 w-3.5 text-foreground" />
              <span className="font-mono font-medium text-foreground">
                {activeLanguageInfo.fileName}
              </span>
            </div>
            <span className="text-muted-foreground">
              CRDT Live Editor · {activeLanguageInfo.label}
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <CollaborativeEditor
              language={activeLanguageInfo.id}
              readOnly={isReadOnly}
              isInitialSynced={isInitialSynced}
              syncStatus={syncStatus}
              initialFallbackCode={initialDocText}
              onMountEditor={attachBinding}
              onRetrySync={reconnect}
            />
          </div>
        </section>

        {/* Right: Video Call & Real-Time Chat */}
        <aside
          className={`min-h-0 flex-col gap-3.5 overflow-y-auto lg:col-span-4 lg:flex ${
            mobileTab === 'video' || mobileTab === 'chat' ? 'flex' : 'hidden'
          }`}
        >
          <div className={mobileTab === 'chat' ? 'hidden lg:block' : 'block'}>
            <VideoCallPanel
              callStatus={webrtc.callStatus}
              callError={webrtc.callError}
              mediaError={webrtc.mediaError}
              localStream={webrtc.localStream}
              remoteStream={webrtc.remoteStream}
              micEnabled={webrtc.micEnabled}
              cameraEnabled={webrtc.cameraEnabled}
              micPermissionState={webrtc.micPermissionState}
              cameraPermissionState={webrtc.cameraPermissionState}
              requestingMic={webrtc.requestingMic}
              requestingCamera={webrtc.requestingCamera}
              remoteMediaState={webrtc.remoteMediaState}
              callDurationSeconds={webrtc.callDurationSeconds}
              localRoleLabel={isMentor ? 'Mentor' : 'Student'}
              remoteRoleLabel={isMentor ? 'Student' : 'Mentor'}
              remoteParticipantName={remoteParticipant?.full_name}
              sessionCompleted={session.status === 'completed'}
              consentPromptOpen={webrtc.consentPromptOpen}
              onConfirmMediaConsent={webrtc.confirmMediaConsent}
              onDismissMediaConsent={webrtc.dismissMediaConsent}
              onStartCall={webrtc.startCall}
              onEndCall={webrtc.endCall}
              onToggleMic={webrtc.toggleMic}
              onToggleCamera={webrtc.toggleCamera}
              onRetryMedia={webrtc.retryFailedMedia}
              onClearMediaError={webrtc.clearMediaError}
              onReconnectCall={webrtc.reconnectCall}
            />
          </div>

          <div
            className={`min-h-0 flex-1 flex-col ${
              mobileTab === 'video' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <ChatPanel
              messages={messages}
              loadingHistory={loadingHistory}
              typingUser={typingUser}
              currentUserId={profile?.id}
              socketConnected={socketConnected}
              disabled={session.status === 'completed'}
              onSendMessage={sendMessage}
              onTyping={emitTyping}
            />
          </div>
        </aside>
      </div>

      {/* Snapshots History Dialog */}
      <Dialog open={snapshotsOpen} onOpenChange={setSnapshotsOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Saved Code Snapshots</DialogTitle>
            <DialogDescription>
              Historical snapshots captured manually or upon session completion.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            {snapshots.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No snapshots saved yet. Click Save Snapshot in the room toolbar to capture the
                current code.
              </p>
            ) : (
              snapshots.map((snap) => (
                <div key={snap.id} className="overflow-hidden rounded-xl border border-border">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-secondary px-3.5 py-2 text-xs">
                    <span className="font-medium text-foreground">
                      {snap.label} · {getEditorLanguageLabel(snap.language)}
                    </span>
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {snap.author?.full_name || 'Participant'} · {formatDateTime(snap.created_at)}
                    </span>
                  </div>
                  <pre className="max-h-60 overflow-auto bg-[#0C0C0F] p-3.5 font-mono text-xs text-[#F5F5F7]">
                    {snap.code}
                  </pre>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Leave Room Confirmation Dialog */}
      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Leave coding room?</DialogTitle>
            <DialogDescription>
              Your code edits and chat messages remain saved. Leaving this room returns you to your
              dashboard without ending the session.
              {isCallActive ? ' Your active audio/video call will be disconnected.' : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setLeaveConfirmOpen(false)}>
              Stay in Room
            </Button>
            <Button onClick={handleConfirmLeaveRoom}>
              Return to Dashboard
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* End Session Confirmation Dialog (Mentor) */}
      <Dialog open={endConfirmOpen} onOpenChange={setEndConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>End 1-on-1 session?</DialogTitle>
            <DialogDescription>
              This marks the session as completed, saves a final code snapshot, and switches the
              editor to read-only archive mode for both participants.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setEndConfirmOpen(false)}
              disabled={endingSession}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleEndSession}
              disabled={endingSession}
            >
              {endingSession ? 'Ending Session...' : 'End Session'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
