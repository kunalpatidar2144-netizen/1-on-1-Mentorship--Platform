import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Code2, GraduationCap, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { SupabaseSetupNotice } from '@/components/layout/AppShell.jsx';
import { BackButton } from '@/components/layout/BackButton.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input, PasswordInput } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/primitives.jsx';
import { cn } from '@/lib/utils.js';

export default function RegisterPage() {
  const { user, profile, loading, profileError, register, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const redirectParam =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : null;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('student');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmationSent, setConfirmationSent] = useState(false);

  if (loading || (user && !profile && !profileError)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-card p-6">
          <div className="h-5 w-44 animate-pulse rounded bg-secondary" />
          <div className="h-4 w-full animate-pulse rounded bg-secondary" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
        </div>
      </div>
    );
  }

  if (user && profile) {
    const dest =
      redirectParam ||
      (profile.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard');
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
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
      const result = await register({ email, password, fullName, role });
      if (result.needsEmailConfirmation) {
        setConfirmationSent(true);
        toast.success('Account created. Check your email to confirm your address.');
      } else {
        toast.success('Account created successfully.');
        const dest =
          redirectParam ||
          (role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard');
        navigate(dest, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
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
              fallbackTo="/"
              label="Back to Home"
              ariaLabel="Back to landing page"
              preferFallback
            />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Create your account</CardTitle>
              <CardDescription>
                Choose whether you are registering as a Mentor or a Student.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {confirmationSent ? (
                <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
                  <p className="font-semibold">Confirmation email sent</p>
                  <p>
                    Please verify your email address ({email}) using the link sent by Supabase,
                    then sign in to access your dashboard.
                  </p>
                  <Button asChild className="w-full">
                    <Link to="/login">Go to Sign In</Link>
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label className="mb-2 block">Account Role</Label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setRole('student')}
                        className={cn(
                          'flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          role === 'student'
                            ? 'border-foreground bg-pastel-student text-foreground shadow-2xs'
                            : 'border-border bg-card text-muted-foreground hover:border-[#CCCCCC] hover:text-foreground dark:hover:border-[#3A3A44]'
                        )}
                      >
                        <GraduationCap
                          className={cn(
                            'h-4 w-4 transition-colors duration-150',
                            role === 'student' ? 'text-foreground' : 'text-muted-foreground'
                          )}
                        />
                        <span className="text-sm font-semibold">Student</span>
                        <span className="text-xs text-muted-foreground">Join live sessions</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRole('mentor')}
                        className={cn(
                          'flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          role === 'mentor'
                            ? 'border-foreground bg-pastel-mentor text-foreground shadow-2xs'
                            : 'border-border bg-card text-muted-foreground hover:border-[#CCCCCC] hover:text-foreground dark:hover:border-[#3A3A44]'
                        )}
                      >
                        <Users
                          className={cn(
                            'h-4 w-4',
                            role === 'mentor' ? 'text-foreground' : 'text-muted-foreground'
                          )}
                        />
                        <span className="text-sm font-semibold">Mentor</span>
                        <span className="text-xs text-muted-foreground">Host & guide 1:1</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@example.com"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <PasswordInput
                      id="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                    <PasswordInput
                      id="confirmPassword"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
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
                    {submitting ? 'Creating Account...' : 'Create Account'}
                  </Button>

                  <p className="text-center text-xs text-muted-foreground">
                    Already have an account?{' '}
                    <Link
                      to={
                        redirectParam
                          ? `/login?redirect=${encodeURIComponent(redirectParam)}`
                          : '/login'
                      }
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
