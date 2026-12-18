import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { cn, formatTimeOnly } from '@/lib/utils.js';

export function ChatPanel({
  messages,
  loadingHistory,
  typingUser,
  currentUserId,
  socketConnected,
  disabled = false,
  onSendMessage,
  onTyping,
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const messagesContainerRef = useRef(null);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages.length]);

  const handleChange = (e) => {
    setDraft(e.target.value);
    onTyping?.(e.target.value.trim().length > 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending || disabled) return;

    setSending(true);
    setSendError('');
    try {
      await onSendMessage(trimmed);
      setDraft('');
      onTyping?.(false);
    } catch (err) {
      setSendError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-foreground" />
          <span className="text-xs font-semibold text-foreground">Session Chat</span>
        </div>
        <span
          className={cn(
            'text-[11px] font-medium',
            socketConnected
              ? 'text-[#15803D] dark:text-[#34D399]'
              : 'text-muted-foreground'
          )}
        >
          {socketConnected ? 'Real-Time Connected' : 'Reconnecting...'}
        </span>
      </div>

      <div ref={messagesContainerRef} className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {loadingHistory ? (
          <div className="space-y-2.5">
            <div className="h-10 w-3/4 animate-pulse rounded-xl bg-secondary" />
            <div className="ml-auto h-10 w-2/3 animate-pulse rounded-xl bg-secondary" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <MessageSquare className="h-6 w-6 text-muted-foreground/60" />
            <p className="mt-2 text-xs font-medium text-foreground">No messages yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Send a message or snippet to start the conversation.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.sender_id === currentUserId;
            return (
              <div
                key={msg.id}
                className={cn('flex flex-col', isOwn ? 'items-end' : 'items-start')}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {isOwn ? 'You' : msg.sender?.full_name || 'Participant'}
                  </span>
                  {msg.sender?.role && (
                    <span className="capitalize">· {msg.sender.role}</span>
                  )}
                  <span className="font-mono tabular-nums">
                    · {formatTimeOnly(msg.created_at)}
                  </span>
                </div>
                <div
                  className={cn(
                    'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words',
                    isOwn
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-secondary text-foreground'
                  )}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}
      </div>

      {typingUser && (
        <div className="px-3.5 pb-1.5 text-[11px] font-medium text-muted-foreground">
          {typingUser} is typing...
        </div>
      )}

      {sendError && (
        <div className="border-t border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
          {sendError}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-border bg-card p-2.5"
      >
        <Input
          value={draft}
          onChange={handleChange}
          placeholder={disabled ? 'Session ended (read-only)' : 'Type a message...'}
          disabled={disabled || sending}
          className="h-9 text-sm"
        />
        <Button
          type="submit"
          size="sm"
          disabled={disabled || sending || !draft.trim()}
          aria-label="Send message"
        >
          <Send className="h-3.5 w-3.5" />
        </Button>
      </form>
    </div>
  );
}
