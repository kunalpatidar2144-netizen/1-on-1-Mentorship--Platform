-- 1-on-1 Mentor–Student Platform: User-Specific Session History Visibility
-- Allows each participant (mentor or student) to remove a session from their own
-- personal history without deleting or modifying the shared session, messages,
-- code snapshots, Yjs documents, or the other participant's history.

CREATE TABLE IF NOT EXISTS public.session_history_visibility (
  session_id UUID NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_hidden BOOLEAN NOT NULL DEFAULT TRUE,
  hidden_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_session_history_visibility_user_hidden
  ON public.session_history_visibility(user_id, is_hidden);

ALTER TABLE public.session_history_visibility ENABLE ROW LEVEL SECURITY;

-- Users can only view their own visibility records
DROP POLICY IF EXISTS "history_visibility_select_own" ON public.session_history_visibility;
CREATE POLICY "history_visibility_select_own"
  ON public.session_history_visibility FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Users can only hide sessions they actually participated in (as mentor or assigned student)
DROP POLICY IF EXISTS "history_visibility_insert_own" ON public.session_history_visibility;
CREATE POLICY "history_visibility_insert_own"
  ON public.session_history_visibility FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_history_visibility.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

-- Users can only update their own visibility records for sessions they participated in
DROP POLICY IF EXISTS "history_visibility_update_own" ON public.session_history_visibility;
CREATE POLICY "history_visibility_update_own"
  ON public.session_history_visibility FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.sessions s
      WHERE s.id = session_history_visibility.session_id
        AND (s.mentor_id = auth.uid() OR s.student_id = auth.uid())
    )
  );

-- Users can only delete their own visibility records
DROP POLICY IF EXISTS "history_visibility_delete_own" ON public.session_history_visibility;
CREATE POLICY "history_visibility_delete_own"
  ON public.session_history_visibility FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);
