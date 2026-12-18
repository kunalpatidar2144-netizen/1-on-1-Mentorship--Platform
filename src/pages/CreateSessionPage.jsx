import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { upsertSessionInCache } from '@/hooks/useDashboardSessions.js';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input, Textarea } from '@/components/ui/input.jsx';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/overlays.jsx';
import { Label } from '@/components/ui/primitives.jsx';
import { apiRequest } from '@/lib/api.js';
import { EDITOR_LANGUAGES, getEditorLanguageLabel } from '@/lib/editorLanguages.js';

export default function CreateSessionPage() {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState('javascript');
  const [expiresInHours, setExpiresInHours] = useState('24');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdSession, setCreatedSession] = useState(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (title.trim().length < 3) {
      setError('Session title must be at least 3 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          language,
          expiresInHours: Number(expiresInHours),
        }),
      });
      upsertSessionInCache(data.session);
      setCreatedSession(data.session);
      toast.success('1-on-1 coding session created.');
    } catch (err) {
      setError(err.message || 'Failed to create session.');
    } finally {
      setSubmitting(false);
    }
  };

  const joinUrl = createdSession
    ? `${window.location.origin}/join/${createdSession.join_token}`
    : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      toast.success('Invite link copied.');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy link.');
    }
  };

  return (
    <AppShell
      title="Create Coding Session"
      breadcrumb="New Session"
      backFallback="/mentor/dashboard"
    >
      <div className="mx-auto max-w-2xl">
        {createdSession ? (
          <Card className="bg-pastel-mentor">
            <CardHeader>
              <CardTitle>Session Created</CardTitle>
              <CardDescription>
                Share this private joining link with one student. Once claimed, no other users can
                enter this 1-on-1 session.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-foreground">{createdSession.title}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono font-medium text-foreground">
                    {getEditorLanguageLabel(createdSession.language)}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span>Status: Pending student join</span>
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <Label className="text-xs text-muted-foreground">Unique Joining Link</Label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code className="flex-1 truncate rounded-lg border border-border bg-secondary px-3 py-2 font-mono text-xs text-foreground">
                    {joinUrl}
                  </code>
                  <Button variant="outline" size="sm" onClick={handleCopy}>
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-3 pt-2">
                <Button variant="outline" onClick={() => navigate('/mentor/dashboard')}>
                  Go to Dashboard
                </Button>
                <Button onClick={() => navigate(`/sessions/${createdSession.id}/room`, { replace: true })}>
                  <ExternalLink className="h-4 w-4" />
                  <span>Enter Live Coding Room</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>New 1-on-1 Coding Session</CardTitle>
              <CardDescription>
                Configure the topic and starting language. A secure invite link and persistent Yjs
                document will be provisioned immediately.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sessionTitle">Session Title</Label>
                  <Input
                    id="sessionTitle"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Binary Trees & Recursion Walkthrough"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sessionDescription">Agenda / Goals (optional)</Label>
                  <Textarea
                    id="sessionDescription"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Topics, exercises, or review goals for this 1-on-1 session..."
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Primary Language</Label>
                    <Select value={language} onValueChange={setLanguage}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select language" />
                      </SelectTrigger>
                      <SelectContent>
                        {EDITOR_LANGUAGES.map((lang) => (
                          <SelectItem key={lang.id} value={lang.id}>
                            {lang.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Invite Link Expiration</Label>
                    <Select value={expiresInHours} onValueChange={setExpiresInHours}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select expiration" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="6">6 Hours</SelectItem>
                        <SelectItem value="24">24 Hours</SelectItem>
                        <SelectItem value="72">3 Days</SelectItem>
                        <SelectItem value="168">7 Days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive animate-page-enter"
                  >
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate('/mentor/dashboard')}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Creating Session...' : 'Create Session & Generate Link'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
