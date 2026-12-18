import React, {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Code2,
  History,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext.jsx';
import { BackButton } from '@/components/layout/BackButton.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/primitives.jsx';
import { cn, getInitials } from '@/lib/utils.js';

const SIDEBAR_STORAGE_KEY = 'mentorlink-sidebar-collapsed';

const WorkspaceShellContext = createContext(null);

export const SupabaseSetupNotice = memo(function SupabaseSetupNotice() {
  const { isConfigured, isClientSupabaseConfigured, serverConfigured } = useAuth();
  if (isConfigured) return null;

  return (
    <div className="border-b border-amber-500/30 bg-amber-50 dark:bg-amber-950/40 px-4 sm:px-6 py-3 text-sm text-amber-950 dark:text-amber-200">
      <div className="mx-auto flex max-w-7xl items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <div className="text-xs sm:text-sm">
          <span className="font-semibold">Supabase environment configuration required: </span>
          <span>
            Configure{' '}
            {!isClientSupabaseConfigured && (
              <code className="rounded bg-amber-200/60 dark:bg-amber-900/60 px-1.5 py-0.5 text-xs">
                VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
              </code>
            )}
            {!isClientSupabaseConfigured && !serverConfigured && ' and '}
            {!serverConfigured && (
              <code className="rounded bg-amber-200/60 dark:bg-amber-900/60 px-1.5 py-0.5 text-xs">
                SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
              </code>
            )}{' '}
            in AI Studio Secrets and run{' '}
            <code className="rounded bg-amber-200/60 dark:bg-amber-900/60 px-1.5 py-0.5 text-xs">
              supabase/migrations/001_initial_schema.sql
            </code>{' '}
            in Supabase SQL Editor.
          </span>
        </div>
      </div>
    </div>
  );
});

const SidebarContent = memo(function SidebarContent({
  collapsed = false,
  isMobile = false,
  pathname,
  dashboardPath,
  navItems,
  isMentor,
  profile,
  onToggleCollapse,
  onCloseMobile,
  onLogout,
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground border-r border-border transition-colors duration-200">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-border transition-[padding] duration-200',
          collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5'
        )}
      >
        {!collapsed && (
          <Link
            to={dashboardPath}
            onClick={isMobile ? onCloseMobile : undefined}
            className="flex min-w-0 items-center gap-2.5 font-display text-[13px] font-bold tracking-tight text-foreground whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#080808] text-white dark:bg-[#F5F5F7] dark:text-[#080808] shrink-0">
              <Code2 className="h-3.5 w-3.5" />
            </span>
            <span className="truncate">1-on-1 Mentorship</span>
          </Link>
        )}

        {!isMobile ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-background hover:text-foreground dark:hover:bg-[#1A1A20] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3" aria-label="Primary Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={isMobile ? onCloseMobile : undefined}
              title={collapsed ? item.label : undefined}
              aria-label={collapsed ? item.label : undefined}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex items-center rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                collapsed ? 'justify-center px-2.5 py-2.5' : 'gap-3 px-3.5 py-2.5',
                active
                  ? 'text-primary-foreground'
                  : 'text-muted-foreground hover:bg-background hover:text-foreground dark:hover:bg-[#1A1A20]'
              )}
            >
              {active && (
                <motion.span
                  layoutId={isMobile ? 'sidebar-active-mobile' : 'sidebar-active-desktop'}
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-primary shadow-[0_1px_3px_rgba(8,8,8,0.12)]"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={cn(
                  'relative z-10 h-4 w-4 shrink-0 transition-colors duration-150',
                  active ? 'text-primary-foreground' : 'text-muted-foreground'
                )}
              />
              {!collapsed && <span className="relative z-10 truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className={cn('shrink-0 border-t border-border', collapsed ? 'p-3' : 'p-4')}>
        <div
          className={cn(
            'flex items-center rounded-xl border border-border transition-colors duration-150',
            isMentor ? 'bg-pastel-mentor' : 'bg-pastel-student',
            collapsed ? 'justify-center p-2' : 'gap-3 p-3'
          )}
          title={collapsed ? `${profile?.full_name || 'Account'} (${profile?.role || 'Member'})` : undefined}
        >
          <Avatar className="h-9 w-9 shrink-0">
            {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.full_name} />}
            <AvatarFallback>{getInitials(profile?.full_name)}</AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {profile?.full_name || 'Account'}
              </p>
              <p className="truncate text-xs text-muted-foreground capitalize">
                {profile?.role || 'Member'}
              </p>
            </div>
          )}
        </div>
        <Button
          variant="outline"
          size={collapsed ? 'icon' : 'sm'}
          onClick={onLogout}
          aria-label="Sign Out"
          title={collapsed ? 'Sign Out' : undefined}
          className={cn('mt-3 w-full', collapsed ? 'justify-center' : 'justify-start')}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </Button>
      </div>
    </div>
  );
});

const AppShellFrame = memo(function AppShellFrame({
  title,
  breadcrumb,
  action,
  backFallback,
  animateKey,
  children,
}) {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const hasMountedSidebarRef = useRef(false);

  useEffect(() => {
    if (!hasMountedSidebarRef.current) {
      hasMountedSidebarRef.current = true;
      return;
    }
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const isMentor = profile?.role === 'mentor';
  const dashboardPath = isMentor ? '/mentor/dashboard' : '/student/dashboard';

  const navItems = useMemo(
    () => [
      { label: 'Dashboard', to: dashboardPath, icon: LayoutDashboard },
      ...(isMentor
        ? [{ label: 'New Session', to: '/sessions/new', icon: Plus }]
        : [{ label: 'Join Session', to: '/join', icon: Link2 }]),
      { label: 'Session History', to: '/history', icon: History },
      { label: 'Profile', to: '/profile', icon: User },
    ],
    [dashboardPath, isMentor]
  );

  const handleLogout = useCallback(async () => {
    await logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
  }, []);

  const openMobile = useCallback(() => {
    setMobileOpen(true);
  }, []);

  const handleDefaultAction = useCallback(() => {
    navigate(isMentor ? '/sessions/new' : '/join');
  }, [isMentor, navigate]);

  const defaultActionButton = useMemo(
    () => (
      <Button size="sm" onClick={handleDefaultAction}>
        {isMentor ? (
          <>
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">New Session</span>
          </>
        ) : (
          <>
            <Link2 className="h-4 w-4" />
            <span className="hidden sm:inline">Join Session</span>
          </>
        )}
      </Button>
    ),
    [handleDefaultAction, isMentor]
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-background text-foreground">
      {/* Desktop Sticky Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 overflow-hidden transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] lg:sticky lg:top-0 lg:block lg:h-screen lg:self-start',
          sidebarCollapsed ? 'w-[76px]' : 'w-64'
        )}
      >
        <SidebarContent
          collapsed={sidebarCollapsed}
          isMobile={false}
          pathname={location.pathname}
          dashboardPath={dashboardPath}
          navItems={navItems}
          isMentor={isMentor}
          profile={profile}
          onToggleCollapse={toggleSidebar}
          onCloseMobile={closeMobile}
          onLogout={handleLogout}
        />
      </aside>

      {/* Mobile Animated Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-[#080808]/45 dark:bg-[#000000]/70 backdrop-blur-xs"
              onClick={closeMobile}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 h-full w-64 max-w-[82vw]"
            >
              <SidebarContent
                collapsed={false}
                isMobile
                pathname={location.pathname}
                dashboardPath={dashboardPath}
                navItems={navItems}
                isMentor={isMentor}
                profile={profile}
                onToggleCollapse={toggleSidebar}
                onCloseMobile={closeMobile}
                onLogout={handleLogout}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <SupabaseSetupNotice />

        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-border bg-card/90 backdrop-blur-md px-3 sm:px-6 transition-colors duration-200">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={openMobile}
              className="shrink-0 rounded-lg border border-border bg-card p-2 text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <BackButton
              fallbackTo={backFallback || dashboardPath}
              label="Back"
              ariaLabel="Go back to previous page"
              ignoreRoomRoutes
              className="shrink-0 px-2 sm:px-3"
            />
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 text-xs text-muted-foreground">
                <span className="truncate hidden xs:inline sm:inline">
                  {isMentor ? 'Mentor Workspace' : 'Student Workspace'}
                </span>
                {breadcrumb && (
                  <>
                    <span aria-hidden="true" className="hidden xs:inline sm:inline">/</span>
                    <span className="truncate font-medium text-foreground">{breadcrumb}</span>
                  </>
                )}
              </div>
              <h1 className="truncate font-display text-sm font-bold text-foreground sm:text-lg">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <ThemeToggle />
            {action || defaultActionButton}
          </div>
        </header>

        <main className="min-w-0 flex-1 bg-background p-4 sm:p-6 lg:p-10">
          <div key={animateKey} className="mx-auto max-w-6xl min-w-0 animate-page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
});

export function WorkspaceLayout() {
  const location = useLocation();
  const [headerConfig, setHeaderConfig] = useState({
    title: 'Workspace',
    breadcrumb: '',
    action: null,
    backFallback: undefined,
  });

  const updateHeader = useCallback((nextConfig) => {
    setHeaderConfig((prev) => {
      if (
        prev.title === nextConfig.title &&
        prev.breadcrumb === nextConfig.breadcrumb &&
        prev.action === nextConfig.action &&
        prev.backFallback === nextConfig.backFallback
      ) {
        return prev;
      }
      return nextConfig;
    });
  }, []);

  return (
    <WorkspaceShellContext.Provider value={updateHeader}>
      <AppShellFrame
        title={headerConfig.title}
        breadcrumb={headerConfig.breadcrumb}
        action={headerConfig.action}
        backFallback={headerConfig.backFallback}
        animateKey={location.pathname}
      >
        <Outlet />
      </AppShellFrame>
    </WorkspaceShellContext.Provider>
  );
}

export const AppShell = memo(function AppShell({
  title,
  breadcrumb,
  action,
  backFallback,
  children,
}) {
  const updateHeader = useContext(WorkspaceShellContext);

  useLayoutEffect(() => {
    if (!updateHeader) return;
    updateHeader({
      title: title || 'Workspace',
      breadcrumb: breadcrumb || '',
      action: action || null,
      backFallback,
    });
  }, [updateHeader, title, breadcrumb, action, backFallback]);

  if (updateHeader) {
    return children;
  }

  return (
    <AppShellFrame
      title={title}
      breadcrumb={breadcrumb}
      action={action}
      backFallback={backFallback}
    >
      {children}
    </AppShellFrame>
  );
});
