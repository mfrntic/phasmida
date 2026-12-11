'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/use-auth';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api'; 
import Spinner from '../components/Spinner';
import ProfileAccountSection from './components/ProfileAccountSection';
import ProfileSecuritySection from './components/ProfileSecuritySection'; 
import ChangePasswordModal from './components/ChangePasswordModal';
import {
  mapProfileToAuthUser,
  resolveAvatarUrl,
} from './profile-utils';
import styles from '../portal.module.css';
import AccountTabs from '../components/AccountTabs';

function parseJsonSafe(response) {
  return response.json().catch(() => null);
}

function extractErrorMessage(payload, fallback) {
  if (!payload) return fallback;
  if (payload?.error?.message) return payload.error.message;
  if (payload?.message) return payload.message;
  return fallback;
}

export default function PortalProfilePage() {
  const auth = useAuth();
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const authUserRef = useRef(auth.user);
  const isAuthenticated = auth.isAuthenticated;
  const updateUser = auth.updateUser;

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    display_name: '',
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
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  useEffect(() => {
    authUserRef.current = auth.user;
  }, [auth.user]);

  const loadProfile = useCallback(async () => {
    if (!coreApiBaseUrl || !isAuthenticated) return;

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
        timezone: payload.timezone ?? 'Europe/Zagreb',
        phone: payload.phone ?? '',
      });
      const mappedUser = mapProfileToAuthUser(payload, authUserRef.current);
      const currentUser = authUserRef.current;

      if (JSON.stringify(currentUser) !== JSON.stringify(mappedUser)) {
        updateUser(mappedUser);
      }
    } catch {
      setError('Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  }, [authedFetch, coreApiBaseUrl, isAuthenticated, updateUser]);

  useEffect(() => {
    if (!isAuthenticated) return;
    queueMicrotask(() => {
      void loadProfile();
    });
  }, [isAuthenticated, loadProfile]);

  const storedAvatarUrl = resolveAvatarUrl(profile?.avatar_url || '', coreApiBaseUrl);
  const currentAvatarUrl = pendingAvatarDataUrl || storedAvatarUrl;

  function handleProfileFieldChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handlePasswordFieldChange(field, value) {
    setPasswordForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleAvatarSelectionReset() {
    setPendingAvatarDataUrl('');
    setAvatarError('');
  }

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

  async function handleAvatarRemove() {
    if (!coreApiBaseUrl) return;

    setAvatarError('');
    setIsSavingAvatar(true);

    try {
      const response = await authedFetch(`${coreApiBaseUrl}/users/me/avatar`, {
        method: 'DELETE',
      });
      const payload = await parseJsonSafe(response);

      if (!response.ok) {
        setAvatarError(extractErrorMessage(payload, 'Failed to remove avatar'));
        return;
      }

      setProfile((prev) => (prev ? { ...prev, avatar_url: null } : prev));
      auth.updateUser({ ...(auth.user || {}), avatar_url: null });
    } catch {
      setAvatarError('Failed to remove avatar');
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
      setIsPasswordModalOpen(false);
    } catch {
      setPasswordError('Failed to change password');
    } finally {
      setIsSavingPassword(false);
    }
  }

  function openPasswordModal() {
    setPasswordError('');
    setPasswordMessage('');
    setPasswordForm({
      current_password: '',
      new_password: '',
      confirm_password: '',
    });
    setIsPasswordModalOpen(true);
  }

  function closePasswordModal() {
    if (isSavingPassword) return;
    setIsPasswordModalOpen(false);
  }

  if (auth.isLoading || isLoading) {
    return <Spinner />;
  }

  return (
    <div>
      <AccountTabs active="/portal/profile" />
      <h1 className={styles.heading}>My Profile</h1>
      <p className={styles.subheading}>Manage your account and security.</p>

      {error ? <p className={styles.message}>{error}</p> : null}

      <div className={styles.profileMainGrid}>
        <ProfileAccountSection
          profile={profile}
          form={form}
          onFieldChange={handleProfileFieldChange}
          onSubmit={handleProfileSave}
          isSavingProfile={isSavingProfile}
          saveProfileError={saveProfileError}
          saveProfileMessage={saveProfileMessage}
          currentAvatarUrl={currentAvatarUrl}
          pendingAvatarDataUrl={pendingAvatarDataUrl}
          isSavingAvatar={isSavingAvatar}
          avatarError={avatarError}
          onAvatarFileChange={handleAvatarFileChange}
          onAvatarUpload={() => {
            void handleAvatarUpload();
          }}
          onAvatarResetSelection={handleAvatarSelectionReset}
          onAvatarRemove={() => {
            void handleAvatarRemove();
          }}
        />

        <ProfileSecuritySection onOpenChangePassword={openPasswordModal} />
      </div>

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={closePasswordModal}
        passwordForm={passwordForm}
        onPasswordFieldChange={handlePasswordFieldChange}
        onSubmit={handlePasswordChange}
        isSavingPassword={isSavingPassword}
        passwordError={passwordError}
        passwordMessage={passwordMessage}
      />
    </div>
  );
}
