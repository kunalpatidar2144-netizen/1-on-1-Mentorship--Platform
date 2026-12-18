import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, ExternalLink, Eye, Play, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { useDashboardSessions } from '@/hooks/useDashboardSessions.js';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { StatusIndicator } from '@/components/layout/StatusIndicator.jsx';
import { SessionDetailDialog } from '@/components/dashboard/SessionDetailDialog.jsx';
import { DeleteHistoryDialog } from '@/components/dashboard/DeleteHistoryDialog.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { apiRequest } from '@/lib/api.js';
import { getEditorLanguageLabel } from '@/lib/editorLanguages.js';
import { formatDateTime } from '@/lib/utils.js';

const ACTIVE_PAGE_SIZE = 10;
const PREVIOUS_PAGE_SIZE = 5;

const MentorProfileBanner = memo(function MentorProfileBanner({ fullName, bio, skills }) {
  const skillsLabel = useMemo(
    () => (skills?.length ? skills.join(' · ') : 'JavaScript · Python'),
    [skills]
  );

  return (
    <div className="bg-pastel-mentor sm:col-span-2 flex h-full min-w-0 flex-col justify-between rounded-2xl border border-border p-6 text-foreground shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">Mentor Workspace</p>
        <h2 className="mt-1.5 truncate font-display text-xl font-bold text-foreground">
          {fullName || 'Mentor'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground break-words">
          {bio || 'Add your mentoring bio and expertise in your profile.'}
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

const MetricCard = memo(function MetricCard({ label, count, subtitle, loading, surfaceClass = '' }) {
  return (
    <Card interactive className={`flex h-full min-w-0 flex-col justify-between ${surfaceClass}`}>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="flex min-h-[2.25rem] items-center font-mono text-3xl font-bold tabular-nums text-foreground">
          {loading ? (
            <span
              className="inline-block h-8 w-12 animate-pulse rounded-md bg-secondary"
              aria-hidden="true"
            />
          ) : (
            count
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{subtitle}</CardContent>
    </Card>
  );
});

const SessionListSkeleton = memo(function SessionListSkeleton({ rows = 2, compact = false }) {
  return (
    <div className="divide-y divide-border" aria-busy="true" aria-label="Loading sessions">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className={`flex min-w-0 flex-col gap-3 ${compact ? 'py-3.5' : 'py-4'} xl:flex-row xl:items-center xl:justify-between`}
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-4 w-48 max-w-[65%] animate-pulse rounded bg-secondary" />
              {!compact && <div className="h-5 w-16 animate-pulse rounded-full bg-secondary" />}
            </div>
            <div className="h-3.5 w-64 max-w-[85%] animate-pulse rounded bg-secondary" />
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

const MentorActiveSessionRow = memo(function MentorActiveSessionRow({
  session,
  isBusy,
  onCopyInvite,
  onSelect,
  onStart,
  onOpenRoom,
  onEnd,
}) {
  const createdLabel = useMemo(() => formatDateTime(session.created_at), [session.created_at]);

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl px-3.5 py-4 -mx-3.5 transition-colors duration-150 hover:bg-secondary/90 xl:flex-row xl:items-center xl:justify-between">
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
            {session.student ? `Student: ${session.student.full_name}` : 'Awaiting student'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{createdLabel}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button size="sm" variant="outline" onClick={() => onCopyInvite(session)}>
          <Copy className="h-3.5 w-3.5" />
          <span>Copy Link</span>
        </Button>

        <Button size="sm" variant="outline" onClick={() => onSelect(session)}>
          <Eye className="h-3.5 w-3.5" />
          <span>Details</span>
        </Button>

        {session.status === 'pending' && (
          <Button
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={() => onStart(session.id)}
          >
            <Play className="h-3.5 w-3.5" />
            <span>Start</span>
          </Button>
        )}

        <Button size="sm" onClick={() => onOpenRoom(session.id)}>
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open Room</span>
        </Button>

        <Button
          size="sm"
          variant="destructive"
          disabled={isBusy}
          onClick={() => onEnd(session.id)}
        >
          <Square className="h-3.5 w-3.5" />
          <span>End</span>
        </Button>
      </div>
    </div>
  );
});

const MentorPreviousSessionRow = memo(function MentorPreviousSessionRow({
  session,
  onSelect,
  onOpenRoom,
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
            {session.student ? `Student: ${session.student.full_name}` : 'No student joined'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">Ended {endedLabel}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button size="sm" variant="outline" onClick={() => onSelect(session)}>
          Details
        </Button>
        <Button size="sm" variant="outline" onClick={() => onOpenRoom(session.id)}>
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

export default function MentorDashboard() {
  const { user, profile, isConfigured } = useAuth();
  const navigate = useNavigate();

  const { sessions, loading, refreshing, error, refresh, updateSession, removeSession } =
    useDashboardSessions({
      userId: profile?.id || user?.id,
      isConfigured,
    });

  const [selectedSession, setSelectedSession] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [busyIds, setBusyIds] = useState(() => ({}));
  const [activeLimit, setActiveLimit] = useState(ACTIVE_PAGE_SIZE);
  const [previousLimit, setPreviousLimit] = useState(PREVIOUS_PAGE_SIZE);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setSessionBusy = useCallback((sessionId, busy) => {
    setBusyIds((prev) => {
      if (Boolean(prev[sessionId]) === busy) return prev;
      const next = { ...prev };
      if (busy) {
        next[sessionId] = true;
      } else {
        delete next[sessionId];
      }
      return next;
    });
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

  const handleCopyInvite = useCallback(async (session) => {
    const url = `${window.location.origin}/join/${session.join_token}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Unique session joining link copied.');
    } catch {
      toast.error('Unable to copy link.');
    }
  }, []);

  const handleStartSession = useCallback(
    async (sessionId) => {
      setSessionBusy(sessionId, true);
      try {
        const res = await apiRequest(`/api/sessions/${sessionId}/start`, { method: 'POST' });
        if (!mountedRef.current) return;
        updateSession(res.session);
        toast.success('Session marked active.');
      } catch (err) {
        if (mountedRef.current) {
          toast.error(err.message || 'Failed to start session.');
        }
      } finally {
        if (mountedRef.current) setSessionBusy(sessionId, false);
      }
    },
    [setSessionBusy, updateSession]
  );

  const handleEndSession = useCallback(
    async (sessionId) => {
      setSessionBusy(sessionId, true);
      try {
        const res = await apiRequest(`/api/sessions/${sessionId}/end`, { method: 'POST' });
        if (!mountedRef.current) return;
        updateSession(res.session);
        toast.success('Session ended and final snapshot saved.');
      } catch (err) {
        if (mountedRef.current) {
          toast.error(err.message || 'Failed to end session.');
        }
      } finally {
        if (mountedRef.current) setSessionBusy(sessionId, false);
      }
    },
    [setSessionBusy, updateSession]
  );

  const handleCreateSession = useCallback(() => {
    navigate('/sessions/new');
  }, [navigate]);

  const handleOpenRoom = useCallback(
    (sessionId) => {
      navigate(`/sessions/${sessionId}/room`);
    },
    [navigate]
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
      <Button size="sm" onClick={handleCreateSession}>
        <Plus className="h-4 w-4" />
        <span className="hidden sm:inline">Create Session</span>
      </Button>
    ),
    [handleCreateSession]
  );

  return (
    <AppShell
      title="Mentor Dashboard"
      breadcrumb="Overview"
      backFallback="/"
      action={headerAction}
    >
      <div className="space-y-6">
        {/* Mentor Summary Banner & Real Session Counts */}
        <div className="grid min-w-0 items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <MentorProfileBanner
            fullName={profile?.full_name}
            bio={profile?.bio}
            skills={profile?.skills}
          />

          <MetricCard
            label="Active & Pending"
            count={activeSessions.length}
            subtitle="Live or waiting for student"
            loading={loading}
            surfaceClass="bg-pastel-lavender"
          />

          <MetricCard
            label="Completed Sessions"
            count={previousSessions.length}
            subtitle="Archived with code snapshots"
            loading={loading}
            surfaceClass="bg-pastel-lime"
          />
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

        {/* Active & Pending Sessions */}
        <Card>
          <CardHeader className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <CardTitle>Active & Pending Sessions</CardTitle>
              <CardDescription>
                Share the unique join link with one student, launch the room, or end completed sessions.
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
              <SessionListSkeleton rows={2} />
            ) : activeSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/70 p-8 text-center">
                <p className="text-sm font-medium text-foreground">No active or pending sessions</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Create a new 1-on-1 coding session to generate a private student joining link.
                </p>
                <Button className="mt-4" size="sm" onClick={handleCreateSession}>
                  <Plus className="h-4 w-4" />
                  <span>Create New Session</span>
                </Button>
              </div>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visibleActiveSessions.map((session) => (
                    <MentorActiveSessionRow
                      key={session.id}
                      session={session}
                      isBusy={Boolean(busyIds[session.id])}
                      onCopyInvite={handleCopyInvite}
                      onSelect={setSelectedSession}
                      onStart={handleStartSession}
                      onOpenRoom={handleOpenRoom}
                      onEnd={handleEndSession}
                    />
                  ))}
                </div>
                {activeSessions.length > visibleActiveSessions.length && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      Showing {visibleActiveSessions.length} of {activeSessions.length} active & pending sessions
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
              <CardDescription>Recently completed 1-on-1 mentoring sessions.</CardDescription>
            </div>
            <Button asChild size="sm" variant="outline" className="shrink-0">
              <Link to="/history">Full History</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <SessionListSkeleton rows={2} compact />
            ) : previousSessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Completed sessions will appear here with saved snapshots and transcripts.
              </p>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visiblePreviousSessions.map((session) => (
                    <MentorPreviousSessionRow
                      key={session.id}
                      session={session}
                      onSelect={setSelectedSession}
                      onOpenRoom={handleOpenRoom}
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
        isMentor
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
