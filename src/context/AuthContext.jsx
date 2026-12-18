import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, getApiUrl } from '@/lib/api.js';
import { clearSessionsCache } from '@/hooks/useDashboardSessions.js';
import { clearRouteHistory } from '@/lib/routeHistory.js';
import { isClientSupabaseConfigured, supabase } from '@/lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [serverConfigured, setServerConfigured] = useState(true);

  const isConfigured = isClientSupabaseConfigured && serverConfigured;
  const profileRef = useRef(null);
  profileRef.current = profile;
  const profileInFlightRef = useRef({ userId: null, promise: null });
  const verifyingLoginRef = useRef(false);

  const loadProfile = useCallback(async (expectedUserId, { force = false } = {}) => {
    if (
      !force &&
      expectedUserId &&
      profileRef.current?.id === expectedUserId
    ) {
      setProfileError('');
      return profileRef.current;
    }

    if (
      !force &&
      expectedUserId &&
      profileInFlightRef.current.promise &&
      profileInFlightRef.current.userId === expectedUserId
    ) {
      return profileInFlightRef.current.promise;
    }

    const request = apiRequest('/api/profiles/me')
      .then((data) => {
        const nextProfile = data.profile || null;
        setProfile(nextProfile);
        setProfileError('');
        return nextProfile;
      })
      .catch((err) => {
        if (err.code === 'SUPABASE_NOT_CONFIGURED') {
          setServerConfigured(false);
        }
        setProfile(null);
        setProfileError(err.message || 'Unable to verify account profile.');
        return null;
      })
      .finally(() => {
        if (profileInFlightRef.current.promise === request) {
          profileInFlightRef.current = { userId: null, promise: null };
        }
      });

    profileInFlightRef.current = { userId: expectedUserId || null, promise: request };
    return request;
  }, []);

  useEffect(() => {
    let active = true;
    let initCompleted = false;
    const healthController = new AbortController();

    async function init() {
      const healthPromise = fetch(getApiUrl('/api/health'), { signal: healthController.signal })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);

      const sessionPromise = supabase
        ? supabase.auth.getSession().catch(() => ({ data: { session: null } }))
        : Promise.resolve({ data: { session: null } });

      const [health, sessionResult] = await Promise.all([healthPromise, sessionPromise]);
      if (!active) return;

      if (health) {
        setServerConfigured(Boolean(health.supabaseConfigured));
      }

      if (!supabase) {
        initCompleted = true;
        setLoading(false);
        return;
      }

      const currentSession = sessionResult?.data?.session || null;
      setSession(currentSession);
      setUser(currentSession?.user || null);

      if (currentSession?.user) {
        await loadProfile(currentSession.user.id);
      } else {
        setProfile(null);
        setProfileError('');
      }

      if (active) {
        initCompleted = true;
        setLoading(false);
      }
    }

    init();

    if (!supabase) {
      return () => {
        active = false;
        healthController.abort();
      };
    }

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!active) return;

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }

      if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setSession(null);
        setUser(null);
        setProfile(null);
        setProfileError('');
        clearSessionsCache();
        clearRouteHistory();
        setLoading(false);
        return;
      }

      // Let init() or active login() role-verification finish before committing state
      if ((event === 'INITIAL_SESSION' && !initCompleted) || verifyingLoginRef.current) {
        return;
      }

      setSession(nextSession);
      setUser(nextSession?.user || null);

      if (nextSession?.user) {
        if (profileRef.current?.id !== nextSession.user.id) {
          await loadProfile(nextSession.user.id);
        }
      } else {
        setProfile(null);
        setProfileError('');
        clearSessionsCache();
      }

      if (active && initCompleted) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      healthController.abort();
      authListener?.subscription?.unsubscribe();
    };
  }, [loadProfile]);

  const register = useCallback(async ({ email, password, fullName, role }) => {
    if (!supabase) {
      throw new Error('Supabase is not configured in environment variables.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role,
        },
      },
    });

    if (error) {
      throw new Error(error.message);
    }

    if (data.session) {
      setSession(data.session);
      setUser(data.user);
      const bootstrapped = await apiRequest('/api/profiles/bootstrap', {
        method: 'POST',
        body: JSON.stringify({ role, full_name: fullName.trim() }),
      });
      setProfile(bootstrapped.profile);
      setProfileError('');
      return { needsEmailConfirmation: false, profile: bootstrapped.profile };
    }

    return { needsEmailConfirmation: true, profile: null };
  }, []);

  const login = useCallback(async ({ email, password, expectedRole }) => {
    if (!supabase) {
      throw new Error('Supabase is not configured in environment variables.');
    }

    verifyingLoginRef.current = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        throw new Error(error.message);
      }

      let loadedProfile = null;
      try {
        const res = await apiRequest('/api/profiles/me', {
          headers: data.session?.access_token
            ? { Authorization: `Bearer ${data.session.access_token}` }
            : {},
        });
        loadedProfile = res.profile || null;
      } catch (err) {
        if (err.code === 'SUPABASE_NOT_CONFIGURED') {
          setServerConfigured(false);
        }
        await supabase.auth.signOut().catch(() => {});
        setSession(null);
        setUser(null);
        setProfile(null);
        setProfileError('');
        throw new Error(err.message || 'Unable to verify your account profile.');
      }

      if (!loadedProfile) {
        await supabase.auth.signOut().catch(() => {});
        setSession(null);
        setUser(null);
        setProfile(null);
        setProfileError('');
        throw new Error('Your account profile could not be verified.');
      }

      if (
        expectedRole &&
        (expectedRole === 'student' || expectedRole === 'mentor') &&
        loadedProfile.role !== expectedRole
      ) {
        await supabase.auth.signOut().catch(() => {});
        clearSessionsCache();
        clearRouteHistory();
        setIsPasswordRecovery(false);
        setSession(null);
        setUser(null);
        setProfile(null);
        setProfileError('');

        const actualLabel = loadedProfile.role === 'mentor' ? 'Mentor' : 'Student';
        const selectedLabel = expectedRole === 'mentor' ? 'Mentor' : 'Student';
        throw new Error(
          `This account is registered as a ${actualLabel}, not a ${selectedLabel}. Please select the "${actualLabel}" role above to sign in.`
        );
      }

      setIsPasswordRecovery(false);
      setSession(data.session);
      setUser(data.user);
      setProfile(loadedProfile);
      setProfileError('');
      return loadedProfile;
    } finally {
      verifyingLoginRef.current = false;
    }
  }, []);

  const logout = useCallback(async () => {
    clearSessionsCache();
    clearRouteHistory();
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch {
      // Clear local auth state even if signOut request fails
    } finally {
      setIsPasswordRecovery(false);
      setSession(null);
      setUser(null);
      setProfile(null);
      setProfileError('');
    }
  }, []);

  const requestPasswordReset = useCallback(async (email) => {
    if (!supabase) {
      throw new Error('Supabase is not configured in environment variables.');
    }

    const trimmedEmail = String(email || '').trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      throw new Error('Please enter a valid registered email address.');
    }

    const redirectTo = `${window.location.origin}/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
      redirectTo,
    });

    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword) => {
    if (!supabase) {
      throw new Error('Supabase is not configured in environment variables.');
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new Error(error.message);
    }

    setIsPasswordRecovery(false);
    return data;
  }, []);

  const refreshProfile = useCallback(() => {
    return loadProfile(user?.id, { force: true });
  }, [loadProfile, user?.id]);

  const updateProfile = useCallback(async (updates) => {
    const data = await apiRequest('/api/profiles/me', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    setProfile(data.profile);
    return data.profile;
  }, []);

  const value = useMemo(
    () => ({
      session,
      user,
      profile,
      loading,
      profileError,
      isPasswordRecovery,
      isConfigured,
      isClientSupabaseConfigured,
      serverConfigured,
      register,
      login,
      logout,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
      updateProfile,
    }),
    [
      session,
      user,
      profile,
      loading,
      profileError,
      isPasswordRecovery,
      isConfigured,
      serverConfigured,
      register,
      login,
      logout,
      requestPasswordReset,
      updatePassword,
      refreshProfile,
      updateProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
