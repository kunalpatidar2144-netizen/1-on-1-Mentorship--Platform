import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Code2, GraduationCap, MessageSquare, ShieldCheck, Users, Video } from 'lucide-react';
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

export default function LoginPage() {
  const { user, profile, loading, profileError, login, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawRedirect = searchParams.get('redirect');
  const redirectParam =
    rawRedirect && rawRedirect.startsWith('/') && !rawRedirect.startsWith('//')
      ? rawRedirect
      : null;
  const resetSuccess = searchParams.get('reset') === 'success';

  const roleParam = searchParams.get('role');
  const initialRole =
    roleParam === 'mentor' ||
    redirectParam?.startsWith('/mentor') ||
    redirectParam?.startsWith('/sessions/new')
      ? 'mentor'
      : 'student';

  const [selectedRole, setSelectedRole] = useState(initialRole);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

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
    const roleDashboard =
      profile.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard';
    const dest =
      redirectParam &&
      !(profile.role === 'student' && (redirectParam.startsWith('/mentor') || redirectParam.startsWith('/sessions/new'))) &&
      !(profile.role === 'mentor' && redirectParam.startsWith('/student'))
        ? redirectParam
        : roleDashboard;
    return <Navigate to={dest} replace />;
  }

  const handleSelectRole = (nextRole) => {
    setSelectedRole(nextRole);
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.includes('@') || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const loadedProfile = await login({
        email,
        password,
        expectedRole: selectedRole,
      });

      if (!loadedProfile || loadedProfile.role !== selectedRole) {
        const actualLabel = loadedProfile?.role === 'mentor' ? 'Mentor' : 'Student';
        const selectedLabel = selectedRole === 'mentor' ? 'Mentor' : 'Student';
        setError(
          `This account is registered as a ${actualLabel}, not a ${selectedLabel}. Please select the "${actualLabel}" role above to sign in.`
        );
        return;
      }

      const roleDashboard =
        loadedProfile.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard';
      const safeRedirect =
        redirectParam &&
        !(loadedProfile.role === 'student' && (redirectParam.startsWith('/mentor') || redirectParam.startsWith('/sessions/new'))) &&
        !(loadedProfile.role === 'mentor' && redirectParam.startsWith('/student'))
          ? redirectParam
          : roleDashboard;

      toast.success(
        `Signed in as ${loadedProfile.role === 'mentor' ? 'Mentor' : 'Student'}.`
      );
      navigate(safeRedirect, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid login credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <SupabaseSetupNotice />

      <div className="grid flex-1 lg:grid-cols-2">
        {/* Pastel Gradient Brand Showcase Panel */}
        <div className="bg-pastel-hero relative flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-border p-6 sm:p-10 lg:p-14">
          <div className="flex items-center justify-between gap-4">
            <Link
              to="/"
              className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-foreground"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#080808] text-white dark:bg-[#F5F5F7] dark:text-[#080808]">
                <Code2 className="h-4 w-4" />
              </span>
              <span>1-on-1 Mentorship Platform</span>
            </Link>
          </div>

          <div className="my-8 lg:my-0 max-w-md space-y-6">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                1-on-1 Live Coding Workspace
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl text-balance">
                Step back into your private coding room.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Collaborate in real time with shared Monaco + Yjs editing, WebRTC audio and video,
                and persistent session history.
              </p>
            </div>

            <div className="space-y-3 border-t border-border pt-5 text-xs text-muted-foreground">
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-lavender text-foreground shrink-0">
                  <Code2 className="h-3.5 w-3.5" />
                </span>
                <span>Conflict-free Yjs CRDT editing in JavaScript & Python</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-soft-cyan text-foreground shrink-0">
                  <Video className="h-3.5 w-3.5" />
                </span>
                <span>Peer-to-peer WebRTC audio and video calling</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-pale-lime text-foreground shrink-0">
                  <MessageSquare className="h-3.5 w-3.5" />
                </span>
                <span>Persistent 1-on-1 chat and saved code snapshots</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-lavender text-foreground shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <span>Role-protected Mentor and Student rooms</span>
              </div>
            </div>
          </div>

          <p className="hidden lg:block text-xs text-muted-foreground">
            Private 1-on-1 mentorship · Mentor & Student Workspaces
          </p>
        </div>

        {/* Form Panel */}
        <div className="relative flex flex-col justify-center bg-background px-4 py-10 sm:px-8 lg:px-14">
          <div className="absolute left-4 right-4 top-4 flex items-center justify-between sm:left-6 sm:right-6 sm:top-6">
            <BackButton
              fallbackTo="/"
              label="Back to Home"
              ariaLabel="Back to landing page"
              preferFallback
            />
            <ThemeToggle />
          </div>

          <div className="mx-auto mt-10 w-full max-w-md sm:mt-8">
            <Card>
              <CardHeader>
                <CardTitle>Sign in to your account</CardTitle>
                <CardDescription>
                  Select your role and sign in to access your private coding workspace.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Role Selection Cards */}
                  <div>
                    <Label className="mb-2 block">Sign in as</Label>
                    <div
                      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                      role="group"
                      aria-label="Select your account role"
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectRole('student')}
                        aria-pressed={selectedRole === 'student'}
                        className={cn(
                          'relative flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          selectedRole === 'student'
                            ? 'border-foreground ring-1 ring-foreground bg-pastel-student text-foreground shadow-sm'
                            : 'border-border bg-card text-muted-foreground hover:border-[#CCCCCC] hover:text-foreground dark:hover:border-[#3A3A44]'
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <GraduationCap
                            className={cn(
                              'h-4 w-4 transition-colors duration-150',
                              selectedRole === 'student'
                                ? 'text-foreground'
                                : 'text-muted-foreground'
                            )}
                          />
                          {selectedRole === 'student' && (
                            <CheckCircle2
                              className="h-4 w-4 text-foreground shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="mt-1 text-sm font-semibold text-foreground">
                          Student
                        </span>
                        <span className="text-xs text-muted-foreground">
                          I want to learn
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSelectRole('mentor')}
                        aria-pressed={selectedRole === 'mentor'}
                        className={cn(
                          'relative flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                          selectedRole === 'mentor'
                            ? 'border-foreground ring-1 ring-foreground bg-pastel-mentor text-foreground shadow-sm'
                            : 'border-border bg-card text-muted-foreground hover:border-[#CCCCCC] hover:text-foreground dark:hover:border-[#3A3A44]'
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <Users
                            className={cn(
                              'h-4 w-4 transition-colors duration-150',
                              selectedRole === 'mentor'
                                ? 'text-foreground'
                                : 'text-muted-foreground'
                            )}
                          />
                          {selectedRole === 'mentor' && (
                            <CheckCircle2
                              className="h-4 w-4 text-foreground shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="mt-1 text-sm font-semibold text-foreground">
                          Mentor
                        </span>
                        <span className="text-xs text-muted-foreground">
                          I want to teach
                        </span>
                      </button>
                    </div>
                  </div>

                  {resetSuccess && (
                    <p
                      role="status"
                      className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 animate-page-enter"
                    >
                      Your password has been updated. Please sign in with your new password.
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="loginEmail">Email Address</Label>
                    <Input
                      id="loginEmail"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="loginPassword">Password</Label>
                      <Link
                        to={
                          email.trim()
                            ? `/forgot-password?email=${encodeURIComponent(email.trim())}`
                            : '/forgot-password'
                        }
                        className="text-xs font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
                      >
                        Forgot Password?
                      </Link>
                    </div>
                    <PasswordInput
                      id="loginPassword"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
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
                    {submitting
                      ? 'Signing In...'
                      : selectedRole === 'mentor'
                        ? 'Sign In as Mentor'
                        : 'Sign In as Student'}
                  </Button>

                  <p className="text-center text-xs text-muted-foreground">
                    Need an account?{' '}
                    <Link
                      to={
                        redirectParam
                          ? `/register?redirect=${encodeURIComponent(redirectParam)}`
                          : '/register'
                      }
                      className="font-semibold text-foreground underline-offset-4 hover:underline"
                    >
                      Create Account
                    </Link>
                  </p>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
