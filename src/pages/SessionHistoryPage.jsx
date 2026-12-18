import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Code2, ExternalLink, MessageSquare, RefreshCw, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { useDashboardSessions } from '@/hooks/useDashboardSessions.js';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { StatusIndicator } from '@/components/layout/StatusIndicator.jsx';
import { DeleteHistoryDialog } from '@/components/dashboard/DeleteHistoryDialog.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/overlays.jsx';
import { apiRequest } from '@/lib/api.js';
import { getEditorLanguageLabel } from '@/lib/editorLanguages.js';
import { formatDateTime } from '@/lib/utils.js';

const HISTORY_PAGE_SIZE = 15;

const HistorySessionRow = memo(function HistorySessionRow({
  session,
  onOpenArchive,
  onOpenRoom,
  onRequestDelete,
}) {
  const createdLabel = useMemo(() => formatDateTime(session.created_at), [session.created_at]);

  return (
    <div className="flex min-w-0 flex-col gap-4 rounded-xl px-3.5 py-4 -mx-3.5 transition-colors duration-150 hover:bg-secondary/90 md:flex-row md:items-center md:justify-between">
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
            Mentor: {session.mentor?.full_name || '—'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="min-w-0 max-w-full truncate">
            Student: {session.student?.full_name || 'Unassigned'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{createdLabel}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button size="sm" variant="outline" onClick={() => onOpenArchive(session)}>
          <Code2 className="h-3.5 w-3.5" />
          <span>Snapshots & Chat</span>
        </Button>
        <Button size="sm" onClick={() => onOpenRoom(session.id)}>
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open Room</span>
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

export default function SessionHistoryPage() {
  const { user, profile, isConfigured } = useAuth();
  const navigate = useNavigate();

  const { sessions, loading, refreshing, error, refresh, removeSession } = useDashboardSessions({
    userId: profile?.id || user?.id,
    isConfigured,
  });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(HISTORY_PAGE_SIZE);

  const [archiveSession, setArchiveSession] = useState(null);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [snapshots, setSnapshots] = useState([]);
  const [messages, setMessages] = useState([]);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const mountedRef = useRef(true);
  const archiveSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setVisibleLimit(HISTORY_PAGE_SIZE);
  }, [search, statusFilter]);

  const filteredSessions = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!query) return true;
      return (
        s.title.toLowerCase().includes(query) ||
        s.mentor?.full_name?.toLowerCase().includes(query) ||
        s.student?.full_name?.toLowerCase().includes(query) ||
        s.language.toLowerCase().includes(query) ||
        getEditorLanguageLabel(s.language).toLowerCase().includes(query)
      );
    });
  }, [sessions, statusFilter, search]);

  const visibleSessions = useMemo(
    () => filteredSessions.slice(0, visibleLimit),
    [filteredSessions, visibleLimit]
  );

  const openArchive = useCallback(async (session) => {
    if (!session?.id) return;
    const seq = ++archiveSeqRef.current;
    setArchiveSession(session);
    setArchiveLoading(true);
    setArchiveError('');
    setSnapshots([]);
    setMessages([]);
    try {
      const [snapRes, msgRes] = await Promise.all([
        apiRequest(`/api/sessions/${session.id}/snapshots`),
        apiRequest(`/api/sessions/${session.id}/messages`),
      ]);
      if (!mountedRef.current || archiveSeqRef.current !== seq) return;
      setSnapshots(snapRes.snapshots || []);
      setMessages(msgRes.messages || []);
    } catch (err) {
      if (!mountedRef.current || archiveSeqRef.current !== seq) return;
      setArchiveError(err.message || 'Failed to load session archive.');
    } finally {
      if (mountedRef.current && archiveSeqRef.current === seq) {
        setArchiveLoading(false);
      }
    }
  }, []);

  const handleCloseArchive = useCallback((open) => {
    if (!open) {
      archiveSeqRef.current += 1;
      setArchiveSession(null);
      setArchiveLoading(false);
      setArchiveError('');
    }
  }, []);

  const handleOpenRoom = useCallback(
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

  const handleShowMore = useCallback(() => {
    setVisibleLimit((prev) => prev + HISTORY_PAGE_SIZE);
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
        setArchiveSession((prev) => (prev?.id === session.id ? null : prev));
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

  return (
    <AppShell title="Session History" breadcrumb="History">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <CardTitle>Authorized Session Archive</CardTitle>
                <CardDescription>
                  Review your 1-on-1 sessions, saved code snapshots, and persisted chat logs.
                </CardDescription>
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search title or participant..."
                    aria-label="Search session history"
                    className="pl-9"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-secondary p-1">
                  {['all', 'active', 'pending', 'completed'].map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setStatusFilter(tab)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ${
                        statusFilter === tab
                          ? 'bg-card text-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={refresh}
                  disabled={loading || refreshing}
                  aria-label="Refresh session history"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{refreshing ? 'Refreshing' : 'Refresh'}</span>
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {error && (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                <span>{error}</span>
                <Button size="sm" variant="outline" onClick={refresh} disabled={loading || refreshing}>
                  Retry
                </Button>
              </div>
            )}

            {loading ? (
              <div className="divide-y divide-border" aria-busy="true" aria-label="Loading session history">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-52 max-w-[65%] animate-pulse rounded bg-secondary" />
                      <div className="h-3.5 w-72 max-w-[85%] animate-pulse rounded bg-secondary" />
                    </div>
                    <div className="flex gap-2">
                      <div className="h-8 w-28 animate-pulse rounded-lg bg-secondary" />
                      <div className="h-8 w-24 animate-pulse rounded-lg bg-secondary" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/70 p-8 text-center">
                <p className="text-sm font-medium text-foreground">No matching sessions found</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sessions you mentor or join will appear here with full code and chat archives.
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-border">
                  {visibleSessions.map((session) => (
                    <HistorySessionRow
                      key={session.id}
                      session={session}
                      onOpenArchive={openArchive}
                      onOpenRoom={handleOpenRoom}
                      onRequestDelete={handleRequestDelete}
                    />
                  ))}
                </div>
                {filteredSessions.length > visibleSessions.length && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      Showing {visibleSessions.length} of {filteredSessions.length} sessions
                    </span>
                    <Button size="sm" variant="outline" onClick={handleShowMore}>
                      Show more
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(archiveSession)} onOpenChange={handleCloseArchive}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader className="min-w-0">
            <DialogTitle className="truncate pr-6">{archiveSession?.title}</DialogTitle>
            <DialogDescription>
              Saved code snapshots and persisted 1-on-1 chat history.
            </DialogDescription>
          </DialogHeader>

          {archiveLoading ? (
            <div className="space-y-3 py-4" aria-busy="true">
              <div className="h-24 animate-pulse rounded-xl bg-secondary" />
              <div className="h-24 animate-pulse rounded-xl bg-secondary" />
            </div>
          ) : archiveError ? (
            <div
              role="alert"
              className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              <span>{archiveError}</span>
              <Button size="sm" variant="outline" onClick={() => openArchive(archiveSession)}>
                Retry
              </Button>
            </div>
          ) : (
            <Tabs defaultValue="snapshots" className="mt-2">
              <TabsList>
                <TabsTrigger value="snapshots">
                  Code Snapshots ({snapshots.length})
                </TabsTrigger>
                <TabsTrigger value="messages">
                  Chat Transcript ({messages.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="snapshots" className="space-y-4 pt-2">
                {snapshots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No code snapshots were saved during this session.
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
              </TabsContent>

              <TabsContent value="messages" className="space-y-3 pt-2">
                {messages.length === 0 ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MessageSquare className="h-4 w-4" />
                    <span>No chat messages recorded in this session.</span>
                  </div>
                ) : (
                  <div className="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-border bg-secondary/70 p-3.5">
                    {messages.map((msg) => (
                      <div key={msg.id} className="text-sm">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                          <span className="font-semibold text-foreground">
                            {msg.sender?.full_name || 'Participant'}{' '}
                            <span className="font-normal capitalize text-muted-foreground">
                              ({msg.sender?.role || 'user'})
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-muted-foreground">
                            {formatDateTime(msg.created_at)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-foreground whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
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
