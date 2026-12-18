-- 1-on-1 Mentor–Student Platform: Initial Schema & Row Level Security
-- Run this migration in your Supabase SQL Editor before using the app.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('mentor', 'student')),
  bio TEXT NOT NULL DEFAULT '',
  skills TEXT[] NOT NULL DEFAULT '{}',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'javascript' CHECK (language IN ('javascript', 'python')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed')),
  join_token TEXT UNIQUE NOT NULL,
  document_key TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT different_participants CHECK (student_id IS NULL OR student_id <> mentor_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(trim(content)) > 0 AND char_length(content) <= 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.code_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  language TEXT NOT NULL CHECK (language IN ('javascript', 'python')),
  code TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Manual Snapshot',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.session_documents (
  session_id UUID PRIMARY KEY REFERENCES public.sessions(id) ON DELETE CASCADE,
  document_key TEXT UNIQUE NOT NULL,
  yjs_state TEXT NOT NULL,
  plain_text TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'javascript' CHECK (language IN ('javascript', 'python')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_sessions_mentor_id ON public.sessions(mentor_id);
CREATE INDEX IF NOT EXISTS idx_sessions_student_id ON public.sessions(student_id);
CREATE INDEX IF NOT EXISTS idx_sessions_join_token ON public.sessions(join_token);
CREATE INDEX IF NOT EXISTS idx_sessions_status ON public.sessions(status);
CREATE INDEX IF NOT EXISTS idx_messages_session_created ON public.messages(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_snapshots_session_created ON public.code_snapshots(session_id, created_at DESC);

-- ============================================================================
-- 3. UPDATED_AT TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_sessions_updated_at ON public.sessions;
CREATE TRIGGER trg_sessions_updated_at
  BEFORE UPDATE ON public.sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_session_documents_updated_at ON public.session_documents;
CREATE TRIGGER trg_session_documents_updated_at
  BEFORE UPDATE ON public.session_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically create a profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role TEXT;
  user_name TEXT;
BEGIN
  user_role := COALESCE(NEW.raw_user_meta_data->>'role', 'student');
  IF user_role NOT IN ('mentor', 'student') THEN
    user_role := 'student';
  END IF;

  user_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    split_part(COALESCE(NEW.email, 'User'), '@', 1)
  );

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, COALESCE(NEW.email, ''), user_name, user_role)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) & POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_documents ENABLE ROW LEVEL SECURITY;

-- Profiles: Read own profile or co-participant profile; modify only own profile
DROP POLICY IF EXISTS "profiles_select_self_or_coparticipant" ON public.profiles;
CREATE POLICY "profiles_select_self_or_coparticipant"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    auth.uid() = id
    OR EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE (s.mentor_id = auth.uid() AND s.student_id = profiles.id)
         OR (s.student_id = auth.uid() AND s.mentor_id = profiles.id)
    )
  );

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Sessions: Only mentor and assigned student can select; only mentors can create/update their own sessions
DROP POLICY IF EXISTS "sessions_select_participants" ON public.sessions;
CREATE POLICY "sessions_select_participants"
  ON public.sessions FOR SELECT
  TO authenticated
  USING (auth.uid() = mentor_id OR auth.uid() = student_id);

DROP POLICY IF EXISTS "sessions_insert_mentor_only" ON public.sessions;
CREATE POLICY "sessions_insert_mentor_only"
  ON public.sessions FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = mentor_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'mentor'
    )
  );

DROP POLICY IF EXISTS "sessions_update_mentor_or_assigned" ON public.sessions;
CREATE POLICY "sessions_update_mentor_or_assigned"
  ON public.sessions FOR UPDATE
  TO authenticated
  USING (auth.uid() = mentor_id OR auth.uid() = student_id)
  WITH CHECK (auth.uid() = mentor_id OR auth.uid() = student_id);

-- Messages: Participants only
DROP POLICY IF EXISTS "messages_select_participants" ON public.messages;
CREATE POLICY "messages_select_participants"
  ON public.messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = messages.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "messages_insert_participants" ON public.messages;
CREATE POLICY "messages_insert_participants"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = messages.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

-- Code Snapshots: Participants only
DROP POLICY IF EXISTS "snapshots_select_participants" ON public.code_snapshots;
CREATE POLICY "snapshots_select_participants"
  ON public.code_snapshots FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = code_snapshots.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "snapshots_insert_participants" ON public.code_snapshots;
CREATE POLICY "snapshots_insert_participants"
  ON public.code_snapshots FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = created_by
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = code_snapshots.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

-- Session Documents: Participants only
DROP POLICY IF EXISTS "documents_select_participants" ON public.session_documents;
CREATE POLICY "documents_select_participants"
  ON public.session_documents FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_documents.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "documents_upsert_participants" ON public.session_documents;
CREATE POLICY "documents_upsert_participants"
  ON public.session_documents FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_documents.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_documents.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );
