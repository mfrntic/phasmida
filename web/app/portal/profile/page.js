'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiImage, FiLock, FiSave, FiUploadCloud, FiUser } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import Spinner from '../components/Spinner';
import styles from '../portal.module.css';

function parseJsonSafe(response) {
  return response.json().catch(() => null);
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

function resolveAvatarUrl(avatarUrl, coreApiBaseUrl) {
  if (!avatarUrl) return '';
  if (avatarUrl.startsWith('data:image/')) return avatarUrl;
  if (/^https?:\/\//.test(avatarUrl)) return avatarUrl;
  if (!coreApiBaseUrl) return avatarUrl;
  return `${coreApiBaseUrl}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
}

function mapProfileToAuthUser(profile, previousUser) {
  return {
    ...(previousUser || {}),
    id: profile.id,
    email: profile.email,
    role: profile.role,
    display_name: profile.display_name ?? null,
    avatar_url: profile.avatar_url ?? null,
    locale: profile.locale ?? 'en',
    timezone: profile.timezone ?? 'Europe/Zagreb',
    phone: profile.phone ?? null,
    subscriptionTier: profile.subscriptionTier ?? 'free',
  };
}

export default function PortalProfilePage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const authUserRef = useRef(auth.user);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    display_name: '',
    locale: 'en',
    timezone: 'Europe/Zagreb',
    phone: '',
  });

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [saveProfileMessage, setSaveProfileMessage] = useState('');
  const [saveProfileError, setSaveProfileError] = useState('');

  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState('');
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');

  useEffect(() => {
    authUserRef.current = auth.user;
  }, [auth.user]);

  const loadProfile = useCallback(async () => {
    if (!coreApiBaseUrl || !auth.isAuthenticated) return;

    setIsLoading(true);
    setError('');

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/users/me`);
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setError(extractErrorMessage(payload, 'Failed to load profile'));
        return;
      }

      setProfile(payload);
      setForm({
        display_name: payload.display_name ?? '',
        locale: payload.locale ?? 'en',
        timezone: payload.timezone ?? 'Europe/Zagreb',
        phone: payload.phone ?? '',
      });
      const mappedUser = mapProfileToAuthUser(payload, authUserRef.current);
      const currentUser = authUserRef.current;

      if (JSON.stringify(currentUser) !== JSON.stringify(mappedUser)) {
        auth.updateUser(mappedUser);
      }
    } catch {
      setError('Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  }, [auth.isAuthenticated, auth.updateUser, authedFetch, coreApiBaseUrl]);

  useEffect(() => {
    if (!auth.isAuthenticated) return;
    queueMicrotask(() => {
      void loadProfile();
    });
  }, [auth.isAuthenticated, loadProfile]);

  const storedAvatarUrl = resolveAvatarUrl(profile?.avatar_url || '', coreApiBaseUrl);
  const currentAvatarUrl = pendingAvatarDataUrl || storedAvatarUrl;

  const currentPlan = useMemo(() => {
    const tier = profile?.subscriptionTier ?? 'free';
    if (tier === 'advanced') return 'Pro Keeper';
    if (tier === 'keeper') return 'Hobby Keeper';
    return 'Free';
  }, [profile?.subscriptionTier]);

  async function handleProfileSave(event) {
    event.preventDefault();
    if (!coreApiBaseUrl) return;

    setSaveProfileError('');
    setSaveProfileMessage('');
    setIsSavingProfile(true);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/users/me`, {
        method: 'PATCH',
        body: JSON.stringify({
          display_name: form.display_name,
          locale: form.locale,
          timezone: form.timezone,
          phone: form.phone,
        }),
      });

      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setSaveProfileError(extractErrorMessage(payload, 'Failed to save profile'));
        return;
      }

      setProfile(payload);
      auth.updateUser(mapProfileToAuthUser(payload, auth.user));
      setSaveProfileMessage('Profile saved.');
    } catch {
      setSaveProfileError('Failed to save profile');
    } finally {
      setIsSavingProfile(false);
    }
  }

  function handleAvatarFileChange(event) {
    const file = event.target.files?.[0];
    setAvatarError('');

    if (!file) {
      setPendingAvatarDataUrl('');
      return;
    }

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select an image file.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Image is too large (max 2MB).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setPendingAvatarDataUrl(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      setAvatarError('Failed to read image file.');
    };
    reader.readAsDataURL(file);
  }

  async function handleAvatarUpload() {
    if (!coreApiBaseUrl || !pendingAvatarDataUrl) return;

    setAvatarError('');
    setIsSavingAvatar(true);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/users/me/avatar`, {
        method: 'POST',
        body: JSON.stringify({ image_data_url: pendingAvatarDataUrl }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setAvatarError(extractErrorMessage(payload, 'Failed to upload avatar'));
        return;
      }

      const avatarUrl = payload?.avatar_url ?? null;
      setProfile((prev) => (prev ? { ...prev, avatar_url: avatarUrl } : prev));
      auth.updateUser({ ...(auth.user || {}), avatar_url: avatarUrl });
      setPendingAvatarDataUrl('');
    } catch {
      setAvatarError('Failed to upload avatar');
    } finally {
      setIsSavingAvatar(false);
    }
  }

  async function handlePasswordChange(event) {
    event.preventDefault();
    if (!coreApiBaseUrl) return;

    setPasswordError('');
    setPasswordMessage('');

    if (passwordForm.new_password.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError('Password confirmation does not match.');
      return;
    }

    setIsSavingPassword(true);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/users/me/change-password`, {
        method: 'POST',
        body: JSON.stringify({
          current_password: passwordForm.current_password,
          new_password: passwordForm.new_password,
        }),
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setPasswordError(extractErrorMessage(payload, 'Failed to change password'));
        return;
      }

      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: '',
      });
      setPasswordMessage('Password changed successfully.');
    } catch {
      setPasswordError('Failed to change password');
    } finally {
      setIsSavingPassword(false);
    }
  }

  if (auth.isLoading || isLoading) {
    return <Spinner />;
  }

  return (
    <div>
      <h1 className={styles.heading}>My Profile</h1>
      <p className={styles.subheading}>Manage your account details, password, avatar, and current plan status.</p>

      {error ? <p className={styles.message}>{error}</p> : null}

      <div className={styles.profileGrid}>
        <section className={styles.bsForm}>
          <header className={styles.bsFormHeader}>
            <div className={styles.bsFormHeaderTitle}>
              <span className={styles.bsFormHeaderEyebrow}>Account</span>
              <span className={styles.bsFormHeaderHint}>Edit your core profile information.</span>
            </div>
          </header>

          <form className={styles.bsBody} onSubmit={handleProfileSave}>
            <div className={styles.bsRow2}>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="profile-email">Email</label>
                <input id="profile-email" className={styles.bsInput} value={profile?.email || ''} disabled readOnly />
              </div>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="profile-role">Role</label>
                <input id="profile-role" className={styles.bsInput} value={profile?.role || 'user'} disabled readOnly />
              </div>
            </div>

            <div className={styles.bsRow2}>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="profile-display-name">Display name</label>
                <input
                  id="profile-display-name"
                  className={styles.bsInput}
                  value={form.display_name}
                  onChange={(event) => setForm((prev) => ({ ...prev, display_name: event.target.value }))}
                  maxLength={100}
                />
              </div>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="profile-phone">Phone</label>
                <input
                  id="profile-phone"
                  className={styles.bsInput}
                  value={form.phone}
                  onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))}
                  maxLength={32}
                />
              </div>
            </div>

            <div className={styles.bsRow2}>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="profile-locale">Locale</label>
                <input
                  id="profile-locale"
                  className={styles.bsInput}
                  value={form.locale}
                  onChange={(event) => setForm((prev) => ({ ...prev, locale: event.target.value }))}
                  maxLength={20}
                />
              </div>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="profile-timezone">Timezone</label>
                <input
                  id="profile-timezone"
                  className={styles.bsInput}
                  value={form.timezone}
                  onChange={(event) => setForm((prev) => ({ ...prev, timezone: event.target.value }))}
                  maxLength={64}
                />
              </div>
            </div>

            {saveProfileError ? <p className={styles.message}>{saveProfileError}</p> : null}
            {saveProfileMessage ? <p className={styles.message}>{saveProfileMessage}</p> : null}

            <div className={styles.bsFormActions}>
              <button type="submit" className={styles.bsPrimaryBtn} disabled={isSavingProfile}>
                <FiSave aria-hidden="true" />
                {isSavingProfile ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        </section>

        <section className={styles.bsForm}>
          <header className={styles.bsFormHeader}>
            <div className={styles.bsFormHeaderTitle}>
              <span className={styles.bsFormHeaderEyebrow}>Profile photo</span>
              <span className={styles.bsFormHeaderHint}>Upload a profile image (max 2MB).</span>
            </div>
          </header>

          <div className={styles.bsBody}>
            <div className={styles.profileAvatarWrap}>
              {currentAvatarUrl ? (
                <img src={currentAvatarUrl} alt="Profile avatar" className={styles.profileAvatarImage} />
              ) : (
                <div className={styles.profileAvatarFallback}>
                  <FiUser aria-hidden="true" />
                </div>
              )}
            </div>

            <div className={styles.bsField}>
              <label className={styles.bsLabel} htmlFor="profile-avatar-file">Select image</label>
              <input
                id="profile-avatar-file"
                type="file"
                accept="image/*"
                className={styles.bsInput}
                onChange={handleAvatarFileChange}
              />
            </div>

            {avatarError ? <p className={styles.message}>{avatarError}</p> : null}

            <div className={styles.bsFormActions}>
              <button
                type="button"
                className={styles.bsPrimaryBtn}
                onClick={() => {
                  void handleAvatarUpload();
                }}
                disabled={!pendingAvatarDataUrl || isSavingAvatar}
              >
                <FiUploadCloud aria-hidden="true" />
                {isSavingAvatar ? 'Uploading…' : 'Upload avatar'}
              </button>
            </div>
          </div>
        </section>

        <section className={styles.bsForm}>
          <header className={styles.bsFormHeader}>
            <div className={styles.bsFormHeaderTitle}>
              <span className={styles.bsFormHeaderEyebrow}>Security</span>
              <span className={styles.bsFormHeaderHint}>Change your account password.</span>
            </div>
          </header>

          <form className={styles.bsBody} onSubmit={handlePasswordChange}>
            <div className={styles.bsField}>
              <label className={styles.bsLabel} htmlFor="current-password">Current password</label>
              <input
                id="current-password"
                type="password"
                className={styles.bsInput}
                value={passwordForm.current_password}
                onChange={(event) => setPasswordForm((prev) => ({ ...prev, current_password: event.target.value }))}
                autoComplete="current-password"
                required
              />
            </div>

            <div className={styles.bsRow2}>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  type="password"
                  className={styles.bsInput}
                  value={passwordForm.new_password}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, new_password: event.target.value }))}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
              <div className={styles.bsField}>
                <label className={styles.bsLabel} htmlFor="confirm-password">Confirm new password</label>
                <input
                  id="confirm-password"
                  type="password"
                  className={styles.bsInput}
                  value={passwordForm.confirm_password}
                  onChange={(event) => setPasswordForm((prev) => ({ ...prev, confirm_password: event.target.value }))}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
            </div>

            {passwordError ? <p className={styles.message}>{passwordError}</p> : null}
            {passwordMessage ? <p className={styles.message}>{passwordMessage}</p> : null}

            <div className={styles.bsFormActions}>
              <button type="submit" className={styles.bsPrimaryBtn} disabled={isSavingPassword}>
                <FiLock aria-hidden="true" />
                {isSavingPassword ? 'Updating…' : 'Change password'}
              </button>
            </div>
          </form>
        </section>

        <section className={styles.bsForm}>
          <header className={styles.bsFormHeader}>
            <div className={styles.bsFormHeaderTitle}>
              <span className={styles.bsFormHeaderEyebrow}>Plan</span>
              <span className={styles.bsFormHeaderHint}>View current pricing plan and choose your next step.</span>
            </div>
          </header>

          <div className={styles.bsBody}>
            <div className={styles.profilePlanBadge}>
              <FiImage aria-hidden="true" />
              <span className={styles.profilePlanValue}>{currentPlan}</span>
            </div>
            <p className={styles.profileHint}>
              Need more devices, longer history, or advanced automation features? Upgrade from your current tier.
            </p>
            <div className={styles.bsFormActions}>
              <a href="/smartcloud" className={styles.bsPrimaryBtn}>View plans</a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
