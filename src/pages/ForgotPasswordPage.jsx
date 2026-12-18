import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Code2, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { SupabaseSetupNotice } from '@/components/layout/AppShell.jsx';
import { BackButton } from '@/components/layout/BackButton.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/primitives.jsx';

export default function ForgotPasswordPage() {
  const { requestPasswordReset, isConfigured } = useAuth();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sentToEmail, setSentToEmail] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(trimmed);
      setSentToEmail(trimmed);
      toast.success('Password reset instructions sent. Check your inbox.');
    } catch (err) {
      setError(err.message || 'Unable to send password reset email.');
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
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Reset your password</CardTitle>
              <CardDescription>
                Enter your registered email address and we will send you a password recovery link.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {sentToEmail ? (
                <div className="space-y-4">
                  <div
                    role="status"
                    className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300"
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>Recovery email sent</span>
                    </div>
                    <p className="text-xs leading-relaxed">
                      We sent password reset instructions to{' '}
                      <span className="font-medium break-all">{sentToEmail}</span>. Open the link in
                      your email to choose a new password.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button asChild className="w-full">
                      <Link to="/login">Return to Sign In</Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() => setSentToEmail('')}
                    >
                      Use a different email
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="resetEmail">Registered Email Address</Label>
                    <Input
                      id="resetEmail"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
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
                    <Mail className="h-4 w-4" />
                    <span>{submitting ? 'Sending Reset Link...' : 'Send Reset Link'}</span>
                  </Button>

                  <p className="text-center text-xs text-muted-foreground">
                    Remembered your password?{' '}
                    <Link
                      to="/login"
                      className="font-semibold text-foreground underline-offset-4 hover:underline"
                    >
                      Sign In
                    </Link>
                  </p>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
