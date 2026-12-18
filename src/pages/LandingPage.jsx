import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
  Database,
  KeyRound,
  Lock,
  Menu,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext.jsx';
import { SupabaseSetupNotice } from '@/components/layout/AppShell.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { AnimatedCodePreview } from '@/components/landing/AnimatedCodePreview.jsx';
import { Button } from '@/components/ui/button.jsx';

export default function LandingPage() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const dashboardPath =
    profile?.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard';

  const scrollToSection = useCallback((sectionId, { updateHash = true } = {}) => {
    const target = document.getElementById(sectionId);
    if (!target) return;

    if (updateHash && typeof window !== 'undefined') {
      const nextHash = `#${sectionId}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(window.history.state, '', `/${nextHash}`);
      }
    }

    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSectionClick = useCallback(
    (e, sectionId) => {
      e.preventDefault();
      setMobileMenuOpen(false);
      requestAnimationFrame(() => {
        scrollToSection(sectionId);
      });
    },
    [scrollToSection]
  );

  // Support navigating to /#workflow, /#capabilities, or /#security from other pages
  useEffect(() => {
    const hashId = location.hash ? location.hash.replace(/^#/, '') : '';
    if (!hashId) return undefined;

    const timer = setTimeout(() => {
      scrollToSection(hashId, { updateHash: false });
    }, 60);

    return () => clearTimeout(timer);
  }, [location.hash, scrollToSection]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SupabaseSetupNotice />

      {/* Strict 3-zone Top Bar */}
      <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-w-0 items-center gap-2 sm:gap-2.5 font-display text-sm sm:text-lg font-bold tracking-tight text-foreground"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#080808] text-white dark:bg-[#F5F5F7] dark:text-[#080808]">
              <Code2 className="h-4 w-4" />
            </span>
            <span className="truncate">1-on-1 Mentorship Platform</span>
          </Link>

          <nav
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-muted-foreground"
            aria-label="Main navigation"
          >
            <a
              href="#workflow"
              onClick={(e) => handleSectionClick(e, 'workflow')}
              className="relative py-1 hover:text-foreground transition-colors duration-150 whitespace-nowrap shrink-0 after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:origin-left after:scale-x-0 after:bg-foreground after:transition-transform after:duration-150 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
            >
              Workflow
            </a>
            <a
              href="#capabilities"
              onClick={(e) => handleSectionClick(e, 'capabilities')}
              className="relative py-1 hover:text-foreground transition-colors duration-150 whitespace-nowrap shrink-0 after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:origin-left after:scale-x-0 after:bg-foreground after:transition-transform after:duration-150 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
            >
              Capabilities
            </a>
            <a
              href="#security"
              onClick={(e) => handleSectionClick(e, 'security')}
              className="relative py-1 hover:text-foreground transition-colors duration-150 whitespace-nowrap shrink-0 after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:origin-left after:scale-x-0 after:bg-foreground after:transition-transform after:duration-150 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
            >
              Security
            </a>
            <Link
              to="/join"
              className="relative py-1 hover:text-foreground transition-colors duration-150 whitespace-nowrap shrink-0 after:absolute after:inset-x-0 after:bottom-0 after:h-[1.5px] after:origin-left after:scale-x-0 after:bg-foreground after:transition-transform after:duration-150 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xs"
            >
              Join Session
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
            <ThemeToggle />
            {user ? (
              <Button asChild size="sm">
                <Link to={dashboardPath}>
                  <span>Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link to="/register">
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="bg-background/98 px-4 py-3 shadow-[0_12px_28px_rgba(8,8,8,0.08)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.45)] lg:hidden animate-page-enter"
          >
            <div className="flex flex-col space-y-1 text-sm font-medium">
              <a
                href="#workflow"
                onClick={(e) => handleSectionClick(e, 'workflow')}
                className="rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Workflow
              </a>
              <a
                href="#capabilities"
                onClick={(e) => handleSectionClick(e, 'capabilities')}
                className="rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Capabilities
              </a>
              <a
                href="#security"
                onClick={(e) => handleSectionClick(e, 'security')}
                className="rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Security
              </a>
              <Link
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Join Session
              </Link>
            </div>
          </nav>
        )}
      </header>

      <main>
        {/* Hero Section with soft Lavender / Cyan / Lime pastel aura */}
        <section className="bg-pastel-hero border-b border-border py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7">
                <p className="text-sm font-medium text-muted-foreground">
                  1-on-1 Live Mentorship & Pair Programming
                </p>
                <h1 className="mt-4 font-display text-[clamp(2.25rem,4.2vw,3.75rem)] font-bold leading-[1.08] tracking-tight text-foreground text-balance">
                  Private coding sessions with real-time editing, chat, and video.
                </h1>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground">
                  Connect a mentor and a student inside an isolated live IDE room powered by
                  conflict-free Yjs Monaco editing, WebRTC audio and video, and persistent
                  PostgreSQL session history.
                </p>

                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <Button asChild size="lg">
                    <Link to={user ? dashboardPath : '/register'}>
                      <span>{user ? 'Go to Dashboard' : 'Create Account'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  {!user && (
                    <Button asChild variant="outline" size="lg">
                      <Link to="/login">Sign In</Link>
                    </Button>
                  )}
                </div>
              </div>

              {/* Minimal SaaS Animated Code Preview Card */}
              <div className="lg:col-span-5">
                <AnimatedCodePreview />
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section id="capabilities" className="scroll-mt-20 bg-background py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl text-balance">
                Built for focused 1-on-1 instruction
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                Every core component runs on live infrastructure with persistent state across
                reconnections.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-foreground">
                  <Code2 className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  Monaco + Yjs CRDT
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Simultaneous multi-cursor editing in JavaScript and Python with WebSocket
                  synchronization and saved snapshots.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-cyan text-foreground">
                  <Video className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  WebRTC Video & Audio
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Peer-to-peer audio and video calling with Socket.IO signaling, mic and camera
                  toggles, and ICE recovery.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pale-lime text-foreground">
                  <MessageSquare className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  Persistent Live Chat
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Real-time mentor-student messaging stored in PostgreSQL so transcripts remain
                  available after sessions end.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-foreground">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  Private 1:1 Isolation
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Unique invite tokens, strict two-participant enforcement, and PostgreSQL Row
                  Level Security protect every session.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Summary */}
        <section
          id="workflow"
          className="scroll-mt-20 border-t border-border bg-background-secondary py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  How a session flows
                </h2>
                <ol className="mt-7 space-y-5 text-sm text-muted-foreground">
                  <li className="border-b border-border pb-4">
                    <span className="font-mono font-semibold text-foreground">01. </span>
                    <span className="font-semibold text-foreground">Create & Invite: </span>
                    Mentor creates a session, picks JavaScript or Python, and shares the unique
                    joining link.
                  </li>
                  <li className="border-b border-border pb-4">
                    <span className="font-mono font-semibold text-foreground">02. </span>
                    <span className="font-semibold text-foreground">Authorize & Join: </span>
                    Student opens the link, claims the single student seat, and activates the room.
                  </li>
                  <li className="border-b border-border pb-4">
                    <span className="font-mono font-semibold text-foreground">03. </span>
                    <span className="font-semibold text-foreground">Pair & Communicate: </span>
                    Both participants code together in Monaco while talking over WebRTC and chatting
                    in real time.
                  </li>
                  <li>
                    <span className="font-mono font-semibold text-foreground">04. </span>
                    <span className="font-semibold text-foreground">Archive & Review: </span>
                    Ending the session saves a final code snapshot and preserves messages and history
                    for both participants.
                  </li>
                </ol>
              </div>

              {/* Pastel Gradient Feature CTA Card */}
              <div className="bg-pastel-mesh rounded-2xl border border-border p-7 sm:p-9 shadow-[0_8px_28px_rgba(8,8,8,0.04)] dark:shadow-none">
                <h3 className="font-display text-xl font-semibold text-foreground">
                  Ready to start mentoring or learning?
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  Register as a Mentor to host coding sessions or as a Student to join via a
                  session link.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button asChild>
                    <Link to="/register">Register Account</Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/login">Sign In</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security Architecture Section */}
        <section
          id="security"
          className="scroll-mt-20 border-t border-border bg-background py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl text-balance">
                Built-in security for every session
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                Every route, WebSocket room, and stored record enforces verified identity and strict
                1-on-1 participant boundaries.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-foreground">
                  <KeyRound className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  Supabase Auth
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Email and password sign-in, password recovery, and Bearer JWT verification across
                  REST APIs, Socket.IO rooms, and Yjs editor connections.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-soft-cyan text-foreground">
                  <Database className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  User Data Protection
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  PostgreSQL Row Level Security protects profiles, messages, snapshots, and documents,
                  while administrative keys remain isolated on the backend.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pale-lime text-foreground">
                  <UserCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  Role-Based Access
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Separate Mentor and Student permissions ensure only mentors create or end
                  sessions and only students can claim open invite seats.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_1px_2px_rgba(8,8,8,0.03)] dark:shadow-none transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#D4D4D4] hover:shadow-[0_12px_28px_rgba(8,8,8,0.06)] dark:hover:border-[#363640]">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lavender text-foreground">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="mt-5 font-display text-base font-semibold text-foreground">
                  Private 1:1 Sessions
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Expiring single-student invite links lock each room to its assigned mentor and
                  student across chat, code sync, and WebRTC signaling.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background-secondary py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#080808] text-white dark:bg-[#F5F5F7] dark:text-[#080808]">
              <Code2 className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-sm font-semibold text-foreground">
              1-on-1 Mentorship Platform
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-6 text-xs font-medium text-muted-foreground" aria-label="Footer navigation">
            <a href="#workflow" onClick={(e) => handleSectionClick(e, 'workflow')} className="hover:text-foreground transition-colors">
              Workflow
            </a>
            <a href="#capabilities" onClick={(e) => handleSectionClick(e, 'capabilities')} className="hover:text-foreground transition-colors">
              Capabilities
            </a>
            <a href="#security" onClick={(e) => handleSectionClick(e, 'security')} className="hover:text-foreground transition-colors">
              Security
            </a>
            <Link to="/join" className="hover:text-foreground transition-colors">
              Join Session
            </Link>
            <Link to="/login" className="hover:text-foreground transition-colors">
              Sign In
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
