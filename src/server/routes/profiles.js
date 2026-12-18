import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { ensureUserProfile, supabaseAdmin } from '../supabaseAdmin.js';

const router = Router();

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ profile: req.profile });
});

router.post('/bootstrap', requireAuth, async (req, res) => {
  try {
    const { role, full_name } = req.body || {};
    const profile = await ensureUserProfile(req.user, role, full_name);
    return res.json({ profile });
  } catch (err) {
    console.error('Profile bootstrap error:', err);
    return res.status(500).json({ error: 'Failed to initialize user profile.' });
  }
});

router.put('/me', requireAuth, async (req, res) => {
  const { full_name, bio, skills, avatar_url } = req.body || {};

  if (typeof full_name !== 'string' || full_name.trim().length < 2 || full_name.trim().length > 80) {
    return res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
  }
  if (bio !== undefined && (typeof bio !== 'string' || bio.length > 600)) {
    return res.status(400).json({ error: 'Bio must be 600 characters or fewer.' });
  }

  let normalizedSkills = req.profile.skills || [];
  if (Array.isArray(skills)) {
    normalizedSkills = skills
      .map((s) => String(s).trim())
      .filter((s) => s.length > 0 && s.length <= 40)
      .slice(0, 12);
  }

  let safeAvatarUrl = req.profile.avatar_url || null;
  if (avatar_url !== undefined) {
    if (avatar_url === null || avatar_url === '') {
      safeAvatarUrl = null;
    } else if (typeof avatar_url === 'string' && /^https?:\/\//i.test(avatar_url.trim())) {
      safeAvatarUrl = avatar_url.trim();
    } else {
      return res.status(400).json({ error: 'Avatar URL must be a valid http(s) URL.' });
    }
  }

  try {
    const { data: updated, error } = await supabaseAdmin
      .from('profiles')
      .update({
        full_name: full_name.trim(),
        bio: typeof bio === 'string' ? bio.trim() : req.profile.bio,
        skills: normalizedSkills,
        avatar_url: safeAvatarUrl,
      })
      .eq('id', req.user.id)
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: 'Failed to update profile.' });
    }
    return res.json({ profile: updated });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Unexpected error updating profile.' });
  }
});

export default router;
