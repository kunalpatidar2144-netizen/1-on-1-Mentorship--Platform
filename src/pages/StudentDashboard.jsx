import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Eye, Link2, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { useDashboardSessions } from '@/hooks/useDashboardSessions.js';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { StatusIndicator } from '@/components/layout/StatusIndicator.jsx';
import { SessionDetailDialog } from '@/components/dashboard/SessionDetailDialog.jsx';
import { DeleteHistoryDialog } from '@/components/dashboard/DeleteHistoryDialog.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import { apiRequest } from '@/lib/api.js';
import { getEditorLanguageLabel } from '@/lib/editorLanguages.js';
import { formatDateTime } from '@/lib/utils.js';

const ACTIVE_PAGE_SIZE = 10;
const PREVIOUS_PAGE_SIZE = 5;

function extractJoinToken(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/join\/([^/?#]+)/i);
  if (match && match[1]) return match[1];
  return trimmed;
}

const StudentProfileBanner = memo(function StudentProfileBanner({ fullName, bio, skills }) {
  const skillsLabel = useMemo(
    () => (skills?.length ? skills.join(' · ') : 'Learning JavaScript & Python'),
    [skills]
  );

  return (
    <div className="bg-pastel-student lg:col-span-2 flex h-full min-w-0 flex-col justify-between rounded-2xl border border-border p-6 text-foreground shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">Student Workspace</p>
        <h2 className="mt-1.5 truncate font-display text-xl font-bold text-foreground">
          {fullName || 'Student'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground break-words">
          {bio || 'Set your learning focus and bio in your profile.'}
        </p>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3.5 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{skillsLabel}</span>
        <Link
          to="/profile"
          className="shrink-0 font-semibold text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
        >
          Edit Profile
        </Link>
      </div>
    </div>
  );
});

const QuickJoinCard = memo(function QuickJoinCard({ onJoinToken }) {
  const [inviteInput, setInviteInput] = useState('');

  const handleSubmit = useCallback(
    (e) => {
      e.preventDefault();
      const token = extractJoinToken(inviteInput);
      if (!token) return;
      onJoinToken(token);
    },
    [inviteInput, onJoinToken]
  );

  return (
    <Card interactive className="lg:col-span-3 flex h-full min-w-0 flex-col justify-between">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Join a Session via Invite Link</CardTitle>
        <CardDescription>
          Paste the unique session URL or invite code shared by your mentor.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <Input
            value={inviteInput}
            onChange={(e) => setInviteInput(e.target.value)}
            placeholder="https://.../join/abc123 or invite token"
            aria-label="Session invite link or token"
            className="min-w-0 flex-1"
          />
          <Button type="submit" className="shrink-0" disabled={!inviteInput.trim()}>
            <Link2 className="h-4 w-4" />
            <span>Continue</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
});

const StudentSessionSkeleton = memo(function StudentSessionSkeleton({ rows = 2, compact = false }) {
  return (
    <div className="divide-y divide-border" aria-busy="true" aria-label="Loading sessions">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className={`flex min-w-0 flex-col gap-3 ${compact ? 'py-3.5' : 'py-4'} sm:flex-row sm:items-center sm:justify-between`}
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-4 w-44 max-w-[65%] animate-pulse rounded bg-secondary" />
              {!compact && <div className="h-5 w-16 animate-pulse rounded-full bg-secondary" />}
            </div>
            <div className="h-3.5 w-60 max-w-[85%] animate-pulse rounded bg-secondary" />
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="h-8 w-20 animate-pulse rounded-lg bg-secondary" />
            <div className="h-8 w-24 animate-pulse rounded-lg bg-secondary" />
          </div>
        </div>
      ))}
    </div>
  );
});

const StudentActiveSessionRow = memo(function StudentActiveSessionRow({
  session,
  onSelect,
  onEnterRoom,
}) {
  const formattedTime = useMemo(
    () => formatDateTime(session.started_at || session.created_at),
    [session.started_at, session.created_at]
  );

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl px-3.5 py-4 -mx-3.5 transition-colors duration-150 hover:bg-secondary/90 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
          <h4 className="min-w-0 max-w-full truncate font-display text-sm font-semibold text-foreground">
            {session.title}
          </h4>
          <StatusIndicator status={session.status} />
        </div>
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="font-mono font-medium text-foreground">
            {getEditorLanguageLabel(session.language)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 max-w-full truncate">
            Mentor: {session.mentor?.full_name || 'Mentor'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formattedTime}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button size="sm" variant="outline" onClick={() => onSelect(session)}>
          <Eye className="h-3.5 w-3.5" />
          <span>Details</span>
        </Button>
        <Button size="sm" onClick={() => onEnterRoom(session.id)}>
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Enter Room</span>
        </Button>
      </div>
    </div>
  );
});

const StudentPreviousSessionRow = memo(function StudentPreviousSessionRow({
  session,
  onSelect,
  onEnterRoom,
  onRequestDelete,
}) {
  const endedLabel = useMemo(
    () => formatDateTime(session.ended_at || session.updated_at),
    [session.ended_at, session.updated_at]
  );

  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl px-3.5 py-3.5 -mx-3.5 transition-colors duration-150 hover:bg-secondary/90 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="truncate text-sm font-medium text-foreground">{session.title}</p>
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="font-mono font-medium text-foreground">
            {getEditorLanguageLabel(session.language)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 max-w-full truncate">
            Mentor: {session.mentor?.full_name || 'Mentor'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">Ended {endedLabel}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button size="sm" variant="outline" onClick={() => onSelect(session)}>
          Details
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEnterRoom(session.id)}>
          Review Room
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onRequestDelete(session)}
          aria-label={`Delete ${session.title} from your history`}
          className="text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Delete</span>
        </Button>
      </div>
    </div>
  );
});

export default function StudentDashboard() {
  const { user, profile, isConfigured } = useAuth();
  const navigate = useNavigate();

  const { sessions, loading, refreshing, error, refresh, removeSession } = useDashboardSessions({
    userId: profile?.id || user?.id,
    isConfigured,
  });

  const [selectedSession, setSelectedSession] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [activeLimit, setActiveLimit] = useState(ACTIVE_PAGE_SIZE);
  const [previousLimit, setPreviousLimit] = useState(PREVIOUS_PAGE_SIZE);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const { activeSessions, previousSessions } = useMemo(() => {
    const active = [];
    const previous = [];
    for (const s of sessions) {
      if (s.status === 'active' || s.status === 'pending') {
        active.push(s);
      } else if (s.status === 'completed') {
        previous.push(s);
      }
    }
    return { activeSessions: active, previousSessions: previous };
  }, [sessions]);

  const visibleActiveSessions = useMemo(
    () => activeSessions.slice(0, activeLimit),
    [activeSessions, activeLimit]
  );

  const visiblePreviousSessions = useMemo(
    () => previousSessions.slice(0, previousLimit),
    [previousSessions, previousLimit]
  );

  const handleJoinToken = useCallback(
    (token) => {
      navigate(`/join/${encodeURIComponent(token)}`);
    },
    [navigate]
  );

  const handleGoToJoin = useCallback(() => {
    navigate('/join');
  }, [navigate]);

  const handleEnterRoom = useCallback(
    (sessionId) => {
      const target = sessions.find((s) => s.id === sessionId);
      if (target?.status === 'completed') {
        navigate(`/sessions/${sessionId}/room`, { state: { reviewArchive: true } });
        return;
      }
      navigate(`/sessions/${sessionId}/room`);
    },
    [navigate, sessions]
  );

  const handleDialogOpenChange = useCallback((open) => {
    if (!open) setSelectedSession(null);
  }, []);

  const handleShowMoreActive = useCallback(() => {
    setActiveLimit((prev) => prev + ACTIVE_PAGE_SIZE);
  }, []);

  const handleShowMorePrevious = useCallback(() => {
    setPreviousLimit((prev) => prev + PREVIOUS_PAGE_SIZE);
  }, []);

  const handleRequestDelete = useCallback((session) => {
    setDeleteError('');
    setDeleteTarget(session);
  }, []);

  const handleDeleteDialogChange = useCallback(
    (open) => {
      if (!open && !deletingHistory) {
        setDeleteTarget(null);
        setDeleteError('');
      }
    },
    [deletingHistory]
  );

  const handleConfirmDelete = useCallback(
    async (session) => {
      if (!session?.id) return;
      setDeletingHistory(true);
      setDeleteError('');
      try {
        await apiRequest(`/api/sessions/${session.id}/history`, { method: 'DELETE' });
        if (!mountedRef.current) return;
        removeSession(session.id);
        setSelectedSession((prev) => (prev?.id === session.id ? null : prev));
        setDeleteTarget(null);
        toast.success('Session removed from your personal history.');
      } catch (err) {
        if (mountedRef.current) {
          const msg = err.message || 'Failed to remove session from history.';
          setDeleteError(msg);
          toast.error(msg);
        }
      } finally {
        if (mountedRef.current) {
          setDeletingHistory(false);
        }
      }
    },
    [removeSession]
  );

  const headerAction = useMemo(
    () => (
      <Button size="sm" onClick={handleGoToJoin}>
        <Link2 className="h-4 w-4" />
        <span className="hidden sm:inline">Join Session</span>
      </Button>
    ),
    [handleGoToJoin]
  );

  return (
    <AppShell
      title="Student Dashboard"
      breadcrumb="Overview"
      backFallback="/"
      action={headerAction}
    >
      <div className="space-y-6">
        {/* Student Profile Banner & Quick Join */}
        <div className="grid min-w-0 items-stretch gap-5 lg:grid-cols-5">
          <StudentProfileBanner
            fullName={profile?.full_name}
            bio={profile?.bio}
            skills={profile?.skills}
          />
          <QuickJoinCard onJoinToken={handleJoinToken} />
        </div>

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={refresh} disabled={loading || refreshing}>
              Retry
            </Button>
          </div>
        )}

        {/* Active Sessions */}
        <Card>
          <CardHeader className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <CardTitle>Active Sessions</CardTitle>
              <CardDescription>
                Your ongoing 1-on-1 coding rooms ready to enter or rejoin.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={refresh}
              disabled={loading || refreshing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <StudentSessionSkeleton rows={2} />
            ) : activeSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/70 p-8 text-center">
                <p className="text-sm font-medium text-foreground">No active sessions yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Paste an invite link above or on the Join Session page to connect with your mentor.
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visibleActiveSessions.map((session) => (
                    <StudentActiveSessionRow
                      key={session.id}
                      session={session}
                      onSelect={setSelectedSession}
                      onEnterRoom={handleEnterRoom}
                    />
                  ))}
                </div>
                {activeSessions.length > visibleActiveSessions.length && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      Showing {visibleActiveSessions.length} of {activeSessions.length} active sessions
                    </span>
                    <Button size="sm" variant="outline" onClick={handleShowMoreActive}>
                      Show more
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Previous Sessions */}
        <Card>
          <CardHeader className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <CardTitle>Previous Sessions</CardTitle>
              <CardDescription>
                Completed sessions and saved snapshots you participated in.
              </CardDescription>
            </div>
            <Button asChild size="sm" variant="outline" className="shrink-0">
              <Link to="/history">Session History</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <StudentSessionSkeleton rows={2} compact />
            ) : previousSessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Your completed sessions will appear here once a mentor ends a session.
              </p>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visiblePreviousSessions.map((session) => (
                    <StudentPreviousSessionRow
                      key={session.id}
                      session={session}
                      onSelect={setSelectedSession}
                      onEnterRoom={handleEnterRoom}
                      onRequestDelete={handleRequestDelete}
                    />
                  ))}
                </div>
                {previousSessions.length > visiblePreviousSessions.length && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      Showing {visiblePreviousSessions.length} of {previousSessions.length} completed sessions
                    </span>
                    <Button size="sm" variant="outline" onClick={handleShowMorePrevious}>
                      Show more
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <SessionDetailDialog
        session={selectedSession}
        open={Boolean(selectedSession)}
        onOpenChange={handleDialogOpenChange}
        isMentor={false}
      />

      <DeleteHistoryDialog
        session={deleteTarget}
        open={Boolean(deleteTarget)}
        deleting={deletingHistory}
        error={deleteError}
        onOpenChange={handleDeleteDialogChange}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}
