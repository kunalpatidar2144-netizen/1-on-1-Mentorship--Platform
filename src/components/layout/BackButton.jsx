import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/AuthContext.jsx';
import { Button } from '@/components/ui/button.jsx';
import { getHistoryIndex, getValidPreviousRoute } from '@/lib/routeHistory.js';
import { cn } from '@/lib/utils.js';

export function hasInAppHistory() {
  return getHistoryIndex() > 0;
}

export function BackButton({
  fallbackTo = '/',
  label = 'Back',
  ariaLabel,
  preferFallback = false,
  ignorePrefixes = [],
  ignoreRoomRoutes = false,
  onBeforeBack,
  className,
  variant = 'outline',
  size = 'sm',
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, profile } = useAuth();

  const handleBack = async () => {
    if (onBeforeBack) {
      await onBeforeBack();
    }

    if (!preferFallback) {
      const prevRoute = getValidPreviousRoute({
        currentPathname: location.pathname,
        isAuthenticated: Boolean(user),
        role: profile?.role || null,
        ignorePrefixes,
      });

      const isIgnoredRoom =
        ignoreRoomRoutes && prevRoute?.pathname?.endsWith('/room');

      if (prevRoute && !isIgnoredRoom) {
        navigate(-1);
        return;
      }
    }

    navigate(fallbackTo);
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleBack}
      aria-label={ariaLabel || label}
      className={cn('gap-1.5', className)}
    >
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}
