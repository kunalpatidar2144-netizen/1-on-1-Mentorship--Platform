import React, { memo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/overlays.jsx';
import { Separator } from '@/components/ui/primitives.jsx';
import { StatusIndicator } from '@/components/layout/StatusIndicator.jsx';
import { getEditorLanguageLabel } from '@/lib/editorLanguages.js';
import { formatDateTime } from '@/lib/utils.js';

export const SessionDetailDialog = memo(function SessionDetailDialog({
  session,
  open,
  onOpenChange,
  isMentor,
}) {
  const navigate = useNavigate();

  const joinUrl = session ? `${window.location.origin}/join/${session.join_token}` : '';

  const handleCopyLink = useCallback(async () => {
    if (!joinUrl) return;
    try {
      await navigator.clipboard.writeText(joinUrl);
      toast.success('Session invite link copied to clipboard.');
    } catch {
      toast.error('Failed to copy invite link.');
    }
  }, [joinUrl]);

  const handleEnterRoom = useCallback(() => {
    if (!session?.id) return;
    onOpenChange(false);
    navigate(`/sessions/${session.id}/room`);
  }, [navigate, onOpenChange, session?.id]);

  if (!session) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader className="min-w-0">
          <div className="flex min-w-0 items-center justify-between gap-4 pr-6">
            <DialogTitle className="min-w-0 truncate">{session.title}</DialogTitle>
            <StatusIndicator status={session.status} />
          </div>
          <DialogDescription className="break-words">
            {session.description || 'Private 1-on-1 live coding mentorship session.'}
          </DialogDescription>
        </DialogHeader>

        <Separator />

        <div className="grid min-w-0 gap-4 text-sm sm:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-border bg-secondary p-3.5">
            <p className="text-xs font-medium text-muted-foreground">Mentor</p>
            <p className="mt-1 truncate font-medium text-foreground">
              {session.mentor?.full_name || 'Assigned Mentor'}
            </p>
            <p className="truncate text-xs text-muted-foreground">{session.mentor?.email || ''}</p>
          </div>

          <div className="min-w-0 rounded-xl border border-border bg-secondary p-3.5">
            <p className="text-xs font-medium text-muted-foreground">Student</p>
            <p className="mt-1 truncate font-medium text-foreground">
              {session.student ? session.student.full_name : 'Waiting for student to join'}
            </p>
            {session.student?.email && (
              <p className="truncate text-xs text-muted-foreground">{session.student.email}</p>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Language</p>
            <p className="mt-1 font-mono text-xs font-medium text-foreground">
              {getEditorLanguageLabel(session.language)}
            </p>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground">Created</p>
            <p className="mt-1 font-mono text-xs tabular-nums text-foreground">
              {formatDateTime(session.created_at)}
            </p>
          </div>

          {session.started_at && (
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Started</p>
              <p className="mt-1 font-mono text-xs tabular-nums text-foreground">
                {formatDateTime(session.started_at)}
              </p>
            </div>
          )}

          {session.ended_at && (
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">Ended</p>
              <p className="mt-1 font-mono text-xs tabular-nums text-foreground">
                {formatDateTime(session.ended_at)}
              </p>
            </div>
          )}
        </div>

        {isMentor && session.status !== 'completed' && (
          <div className="min-w-0 rounded-xl border border-border bg-secondary p-3.5">
            <p className="text-xs font-medium text-foreground">Unique Student Invite Link</p>
            <div className="mt-2 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 truncate rounded-lg border border-border bg-card px-2.5 py-2 font-mono text-xs text-foreground">
                {joinUrl}
              </code>
              <Button size="sm" variant="outline" onClick={handleCopyLink}>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={handleEnterRoom}>
            <ExternalLink className="h-4 w-4" />
            <span>{session.status === 'completed' ? 'View Archive Room' : 'Enter Coding Room'}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});
