import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Code2, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { SupabaseSetupNotice } from '@/components/layout/AppShell.jsx';
import { BackButton } from '@/components/layout/BackButton.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { PasswordInput } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/primitives.jsx';

function parseRecoveryUrlError() {
  if (typeof window === 'undefined') return '';
  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);

  const errorDesc =
    searchParams.get('error_description') ||
    hashParams.get('error_description') ||
    searchParams.get('error') ||
    hashParams.get('error');

  return errorDesc ? errorDesc.replace(/\+/g, ' ').trim() : '';
}

export default function ResetPasswordPage() {
  const { session, loading, isPasswordRecovery, isConfigured, updatePassword, logout } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const urlError = useMemo(() => parseRecoveryUrlError(), []);
  const hasRecoverySession = Boolean(session || isPasswordRecovery);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(password);
      await logout();
      toast.success('Password updated successfully. Please sign in with your new password.');
      navigate('/login?reset=success', { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to update password. Please request a new reset link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-pastel-hero text-foreground flex flex-col">
      <SupabaseSetupNotice />

      <header className="bg-transparent">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-foreground"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#080808] text-white dark:bg-[#F5F5F7] dark:text-[#080808]">
              <Code2 className="h-4 w-4" />
            </span>
            <span className="truncate">1-on-1 Mentorship Platform</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md">
          <div className="mb-4">
            <BackButton
              fallbackTo="/login"
              label="Back to Sign In"
              ariaLabel="Back to sign in page"
              preferFallback
              onBeforeBack={hasRecoverySession ? logout : undefined}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Choose a new password</CardTitle>
              <CardDescription>
                Enter and confirm a new password for your Mentor or Student account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3 py-2" aria-busy="true">
                  <div className="h-10 animate-pulse rounded-lg bg-secondary" />
                  <div className="h-10 animate-pulse rounded-lg bg-secondary" />
                  <div className="h-10 animate-pulse rounded-lg bg-secondary" />
                </div>
              ) : urlError || !hasRecoverySession ? (
                <div className="space-y-4">
                  <div
                    role="alert"
                    className="space-y-1.5 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive"
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>Password reset link unavailable</span>
                    </div>
                    <p className="leading-relaxed">
                      {urlError ||
                        'Your password recovery link is missing, invalid, or has expired. Please request a new reset email.'}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button asChild className="w-full">
                      <Link to="/forgot-password">Request New Reset Link</Link>
                    </Button>
                    <Button asChild variant="outline" className="w-full">
                      <Link to="/login">Return to Sign In</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="newPassword">New Password</Label>
                    <PasswordInput
                      id="newPassword"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      autoComplete="new-password"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirmNewPassword">Confirm New Password</Label>
                    <PasswordInput
                      id="confirmNewPassword"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                      required
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive animate-page-enter"
                    >
                      {error}
                    </p>
                  )}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={submitting || !isConfigured}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{submitting ? 'Updating Password...' : 'Update Password'}</span>
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
