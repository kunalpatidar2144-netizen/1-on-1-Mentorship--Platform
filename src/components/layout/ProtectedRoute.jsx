import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext.jsx';
import { Button } from '@/components/ui/button.jsx';

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, profile, loading, profileError, refreshProfile, logout } = useAuth();
  const location = useLocation();

  if (loading || (user && !profile && !profileError)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="w-full max-w-md space-y-3 rounded-lg border border-border bg-card p-6">
          <div className="h-5 w-44 animate-pulse rounded bg-secondary" />
          <div className="h-4 w-full animate-pulse rounded bg-secondary" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-secondary" />
        </div>
      </div>
    );
  }

  if (!user) {
    const redirectTarget = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirectTarget}`} replace />;
  }

  if (!profile && profileError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-foreground">
              Unable to restore workspace
            </h2>
            <p className="text-sm text-muted-foreground">{profileError}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={refreshProfile}>
              Retry
            </Button>
            <Button type="button" variant="outline" onClick={logout}>
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (allowedRoles && profile && !allowedRoles.includes(profile.role)) {
    const fallbackRoute =
      profile.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard';
    return <Navigate to={fallbackRoute} replace />;
  }

  return children;
}
