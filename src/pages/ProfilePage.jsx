import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext.jsx';
import { AppShell } from '@/components/layout/AppShell.jsx';
import { Button } from '@/components/ui/button.jsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.jsx';
import { Input, Textarea } from '@/components/ui/input.jsx';
import { Avatar, AvatarFallback, AvatarImage, Label, Separator } from '@/components/ui/primitives.jsx';
import { formatDateTime, getInitials } from '@/lib/utils.js';

export default function ProfilePage() {
  const { profile, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [skillsText, setSkillsText] = useState((profile?.skills || []).join(', '));
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mountedRef = useRef(true);
  const lastSyncedKeyRef = useRef('');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!profile) return;
    const syncKey = `${profile.id || ''}:${profile.full_name || ''}:${profile.bio || ''}:${(profile.skills || []).join(',')}:${profile.avatar_url || ''}`;
    if (lastSyncedKeyRef.current === syncKey) return;
    lastSyncedKeyRef.current = syncKey;
    setFullName(profile.full_name || '');
    setBio(profile.bio || '');
    setSkillsText((profile.skills || []).join(', '));
    setAvatarUrl(profile.avatar_url || '');
  }, [profile]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }

    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        bio: bio.trim(),
        skills,
        avatar_url: avatarUrl.trim() || null,
      });
      if (!mountedRef.current) return;
      toast.success('Profile updated.');
    } catch (err) {
      if (mountedRef.current) {
        setError(err.message || 'Failed to save profile.');
      }
    } finally {
      if (mountedRef.current) {
        setSaving(false);
      }
    }
  };

  const isMentor = profile?.role === 'mentor';

  return (
    <AppShell title="User Profile" breadcrumb="Profile">
      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <Card className={`min-w-0 lg:col-span-1 ${isMentor ? 'bg-pastel-mentor' : 'bg-pastel-student'}`}>
          <CardHeader>
            <div className="flex min-w-0 items-center gap-4">
              <Avatar className="h-14 w-14 shrink-0">
                {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt={profile.full_name} />}
                <AvatarFallback className="text-base">{getInitials(profile?.full_name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <CardTitle className="truncate">{profile?.full_name || 'User'}</CardTitle>
                <CardDescription className="mt-1 truncate capitalize">
                  {profile?.role || 'Member'} · {profile?.email}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <Separator />
            <div>
              <p className="text-xs font-medium text-muted-foreground">Account Role</p>
              <p className="mt-1 font-medium capitalize text-foreground">{profile?.role}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Member Since</p>
              <p className="mt-1 font-mono text-xs tabular-nums text-foreground">
                {formatDateTime(profile?.created_at)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Skills & Focus</p>
              <p className="mt-1 break-words text-foreground">
                {profile?.skills?.length ? profile.skills.join(' · ') : 'No skills listed yet'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-2">
          <CardHeader>
            <CardTitle>Profile Details</CardTitle>
            <CardDescription>
              Keep your display name, biography, and technical focus areas up to date.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="profileName">Full Name</Label>
                <Input
                  id="profileName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profileSkills">Skills / Languages (comma separated)</Label>
                <Input
                  id="profileSkills"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="JavaScript, Python, Algorithms, System Design"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profileAvatar">Avatar Image URL (optional)</Label>
                <Input
                  id="profileAvatar"
                  type="url"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profileBio">Bio</Label>
                <Textarea
                  id="profileBio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your background, mentorship style, or learning goals..."
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive animate-page-enter"
                >
                  {error}
                </p>
              )}

              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving Changes...' : 'Save Profile'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
