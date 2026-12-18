import React from 'react';
import { Link } from 'react-router-dom';
import { Code2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext.jsx';
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';
import { Button } from '@/components/ui/button.jsx';

export default function NotFoundPage() {
  const { user, profile } = useAuth();
  const returnPath = user
    ? profile?.role === 'mentor'
      ? '/mentor/dashboard'
      : '/student/dashboard'
    : '/';

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-pastel-hero px-6 text-center text-foreground">
      <div className="absolute right-6 top-6">
        <ThemeToggle />
      </div>
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#080808] text-white dark:bg-[#F5F5F7] dark:text-[#080808]">
        <Code2 className="h-6 w-6" />
      </div>
      <p className="mt-5 font-mono text-sm font-semibold text-muted-foreground">404</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-foreground">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The page or session route you requested does not exist or may have moved.
      </p>
      <Button asChild className="mt-6">
        <Link to={returnPath}>
          {user ? 'Return to Dashboard' : 'Return Home'}
        </Link>
      </Button>
    </div>
  );
}
