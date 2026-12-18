import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { upsertSessionInCache } from '@/hooks/useDashboardSessions.js';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { StatusIndicator } from '@/components/layout/StatusIndicator.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/primitives.jsx';
import { apiRequest } from '@/lib/api.js';
import { getEditorLanguageLabel } from '@/lib/editorLanguages.js';
import { formatDateTime } from '@/lib/utils.js';

function parseToken(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/join\/([^/?#]+)/i);
  return match?.[1] || trimmed;
}

export default function JoinSessionPage() {
  const { token: routeToken } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();

  const [tokenInput, setTokenInput] = useState(routeToken || '');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(Boolean(routeToken));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const lookupInvite = async (tokenValue) => {
    const cleanToken = parseToken(tokenValue);
    if (!cleanToken) {
      setError('Please enter a valid invite link or token.');
      return;
    }

    setLoading(true);
    setError('');
    setPreview(null);
    try {
      const data = await apiRequest(`/api/sessions/lookup/${encodeURIComponent(cleanToken)}`);
      setPreview({ ...data.preview, token: cleanToken });
    } catch (err) {
      setError(err.message || 'Invalid session invite link.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeToken) {
      setTokenInput(routeToken);
      lookupInvite(routeToken);
    }
  }, [routeToken]);

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    const clean = parseToken(tokenInput);
    if (clean) {
      navigate(`/join/${encodeURIComponent(clean)}`);
    }
  };

  const handleJoinSession = async () => {
    if (!preview?.token) return;
    setJoining(true);
    setError('');
    try {
      const data = await apiRequest(`/api/sessions/join/${encodeURIComponent(preview.token)}`, {
        method: 'POST',
      });
      upsertSessionInCache(data.session);
      toast.success('Joined 1-on-1 coding session.');
      navigate(`/sessions/${data.session.id}/room`, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to join session.');
    } finally {
      setJoining(false);
    }
  };

  const blockedReason = preview
    ? preview.is_full
      ? 'This 1-on-1 session already has an assigned student.'
      : preview.is_expired
        ? 'This invite link has expired.'
        : preview.status === 'completed' && !preview.already_participant
          ? 'This session has already ended.'
          : profile?.role === 'mentor' && !preview.is_mentor_owner
            ? 'Mentor accounts cannot join another mentor’s session as a student.'
            : ''
    : '';

  return (
    <AppShell title="Join Coding Session" breadcrumb="Join">
      <div className="mx-auto max-w-xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Enter Session Invite Link</CardTitle>
            <CardDescription>
              Paste the unique invite URL or token provided by your mentor.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLookupSubmit} className="space-y-3">
              <Label htmlFor="inviteTokenInput">Invite Link or Token</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="inviteTokenInput"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="https://.../join/..."
                />
                <Button type="submit" disabled={!tokenInput.trim() || loading}>
                  <Link2 className="h-4 w-4" />
                  <span>Check Link</span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="space-y-3 pt-6">
              <div className="h-5 w-48 animate-pulse rounded bg-secondary" />
              <div className="h-4 w-full animate-pulse rounded bg-secondary" />
              <div className="h-10 w-32 animate-pulse rounded bg-secondary" />
            </CardContent>
          </Card>
        )}

        {error && !loading && (
          <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-medium">Unable to access session invite</p>
              <p className="mt-1 text-xs">{error}</p>
            </div>
          </div>
        )}

        {preview && !loading && (
          <Card className="bg-pastel-student">
            <CardHeader>
              <div className="flex items-center justify-between gap-4">
                <CardTitle>{preview.title}</CardTitle>
                <StatusIndicator status={preview.status} />
              </div>
              <CardDescription>
                {preview.description || 'Private 1-on-1 live coding session.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-medium text-muted-foreground">Mentor</p>
                  <p className="mt-1 font-medium text-foreground">
                    {preview.mentor?.full_name || 'Mentor'}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-xs font-medium text-muted-foreground">Language</p>
                  <p className="mt-1 font-mono text-xs font-medium text-foreground">
                    {getEditorLanguageLabel(preview.language)}
                  </p>
                </div>
                {preview.expires_at && (
                  <div className="sm:col-span-2">
                    <p className="text-xs font-medium text-muted-foreground">Link Expires</p>
                    <p className="mt-1 font-mono text-xs tabular-nums text-foreground">
                      {formatDateTime(preview.expires_at)}
                    </p>
                  </div>
                )}
              </div>

              {blockedReason ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  {blockedReason}
                </div>
              ) : (
                <div className="flex justify-end pt-2">
                  <Button onClick={handleJoinSession} disabled={joining}>
                    <span>
                      {joining
                        ? 'Joining Session...'
                        : preview.already_participant
                          ? 'Enter Coding Room'
                          : 'Confirm & Join Session'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
