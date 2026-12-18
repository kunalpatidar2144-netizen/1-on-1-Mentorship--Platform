import React, { memo } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/overlays.jsx';

export const DeleteHistoryDialog = memo(function DeleteHistoryDialog({
  session,
  open,
  deleting,
  error,
  onOpenChange,
  onConfirm,
}) {
  if (!session) return null;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !deleting && onOpenChange(nextOpen)}>
      <DialogContent className="max-w-md">
        <DialogHeader className="min-w-0">
          <div className="flex items-center gap-2.5 pr-6">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <DialogTitle className="min-w-0 truncate">Delete from History</DialogTitle>
          </div>
          <DialogDescription className="pt-2 leading-relaxed">
            Are you sure you want to remove{' '}
            <span className="font-semibold text-foreground">{session.title}</span> from your
            personal session history?
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-secondary/70 p-3.5 text-xs leading-relaxed text-muted-foreground">
          This session will only be removed from your personal history. The other participant&apos;s
          session history, shared code snapshots, and chat messages will not be affected.
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => onConfirm(session)}
            disabled={deleting}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{deleting ? 'Deleting...' : 'Confirm Delete'}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
});
