import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/context/AuthContext.jsx';
import { ThemeProvider, useTheme } from '@/context/ThemeContext.jsx';
import { WorkspaceLayout } from '@/components/layout/AppShell.jsx';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute.jsx';
import { recordRouteVisit } from '@/lib/routeHistory.js';
import LandingPage from '@/pages/LandingPage.jsx';
import RegisterPage from '@/pages/RegisterPage.jsx';
import LoginPage from '@/pages/LoginPage.jsx';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from '@/pages/ResetPasswordPage.jsx';
import MentorDashboard from '@/pages/MentorDashboard.jsx';
import StudentDashboard from '@/pages/StudentDashboard.jsx';
import CreateSessionPage from '@/pages/CreateSessionPage.jsx';
import JoinSessionPage from '@/pages/JoinSessionPage.jsx';
import LiveSessionRoomPage from '@/pages/LiveSessionRoomPage.jsx';
import ProfilePage from '@/pages/ProfilePage.jsx';
import SessionHistoryPage from '@/pages/SessionHistoryPage.jsx';
import NotFoundPage from '@/pages/NotFoundPage.jsx';

const RoleDashboardRedirect = React.memo(function RoleDashboardRedirect() {
  const { user, profile, loading } = useAuth();
  if (loading || (user && !profile)) return null;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={profile?.role === 'mentor' ? '/mentor/dashboard' : '/student/dashboard'}
      replace
    />
  );
});

const ThemedToaster = React.memo(function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="top-right" richColors />;
});

function AnimatedRoutes() {
  const location = useLocation();

  useEffect(() => {
    recordRouteVisit(location.pathname, location.search);
  }, [location.pathname, location.search]);

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <RoleDashboardRedirect />
          </ProtectedRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <WorkspaceLayout />
          </ProtectedRoute>
        }
      >
        <Route
          path="/mentor/dashboard"
          element={
            <ProtectedRoute allowedRoles={['mentor']}>
              <MentorDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/student/dashboard"
          element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/sessions/new"
          element={
            <ProtectedRoute allowedRoles={['mentor']}>
              <CreateSessionPage />
            </ProtectedRoute>
          }
        />

        <Route path="/join" element={<JoinSessionPage />} />
        <Route path="/join/:token" element={<JoinSessionPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/history" element={<SessionHistoryPage />} />
      </Route>

      <Route
        path="/sessions/:id/room"
        element={
          <ProtectedRoute>
            <LiveSessionRoomPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <BrowserRouter>
          <AuthProvider>
            <AnimatedRoutes />
            <ThemedToaster />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </MotionConfig>
  );
}
