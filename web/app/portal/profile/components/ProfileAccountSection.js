import { useRef, useState } from 'react';
import { FiCamera, FiCheck, FiSave, FiTrash2, FiUploadCloud, FiUser } from 'react-icons/fi';
import styles from '../../portal.module.css';

const ROLE_OPTIONS = ['user', 'admin'];

const TIMEZONE_OPTIONS = [
  'Europe/Zagreb',
  'Europe/Belgrade',
  'Europe/Sarajevo',
  'Europe/Ljubljana',
  'Europe/Skopje',
  'Europe/Budapest',
  'UTC',
];

function formatRoleLabel(role) {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export default function ProfileAccountSection({
  profile,
  form,
  onFieldChange,
  onSubmit,
  isSavingProfile,
  saveProfileError,
  saveProfileMessage,
  currentAvatarUrl,
  pendingAvatarDataUrl,
  isSavingAvatar,
  avatarError,
  onAvatarFileChange,
  onAvatarUpload,
  onAvatarResetSelection,
  onAvatarRemove,
}) {
  const fileInputRef = useRef(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const activeRoles = new Set(
    String(profile?.role || 'user')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );

  if (activeRoles.size === 0) {
    activeRoles.add('user');
  }

  const roleOptions = Array.from(new Set([...ROLE_OPTIONS, ...Array.from(activeRoles)]));
  const timezoneOptions = Array.from(
    new Set([form.timezone, ...TIMEZONE_OPTIONS].filter((item) => typeof item === 'string' && item.length > 0))
  );
  const avatarRoles = String(profile?.role || '')
    .split(',')
    .map((r) => r.trim().toLowerCase())
    .filter(Boolean);
  const isAdmin = avatarRoles.includes('admin');
  const avatarExtraRoles = avatarRoles.filter((r) => r !== 'admin');
  const hasPendingAvatar = Boolean(pendingAvatarDataUrl);
  const hasStoredAvatar = Boolean(profile?.avatar_url);
  const displayName = form.display_name?.trim() || profile?.email || '';

  function handlePhotoClick() {
    setIsPickerOpen(true);
    requestAnimationFrame(() => {
      fileInputRef.current?.click();
    });
  }

  function handleDiscard() {
    onAvatarResetSelection();
    setIsPickerOpen(false);
  }

  async function handleSavePhoto() {
    await onAvatarUpload();
    setIsPickerOpen(false);
  }

  return (
    <section className={`${styles.bsForm} ${styles.profileAccountSection}`}>
      <header className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <span className={styles.bsFormHeaderEyebrow}>Account</span>
          <span className={styles.bsFormHeaderHint}>Edit your core profile information.</span>
        </div>
      </header>

      {/* ── Avatar strip ─────────────────────────────── */}
      <div className={styles.profileAvatarStrip}>
        <button
          type="button"
          className={styles.profileAvatarPreviewBtn}
          onClick={handlePhotoClick}
          disabled={isSavingAvatar}
          aria-label="Change profile photo"
        >
          {currentAvatarUrl ? (
            <img src={currentAvatarUrl} alt="Profile photo" className={styles.profileAvatarImg} />
          ) : (
            <span className={styles.profileAvatarFallback}>
              <FiUser aria-hidden="true" />
            </span>
          )}
          <span className={styles.profileAvatarHoverOverlay}>
            <FiCamera aria-hidden="true" />
          </span>
        </button>

        <div className={styles.profileAvatarMeta}>
          <div className={styles.profileAvatarTopRow}>
            {displayName && <p className={styles.profileAvatarDisplayName}>{displayName}</p>}
            {isAdmin ? (
              <span className={`${styles.profileAvatarChip} ${styles.profileAvatarAdminChip}`}>Admin</span>
            ) : null}
          </div>
          <p className={styles.profileAvatarEmail}>{profile?.email || ''}</p>
          {avatarExtraRoles.length > 0 && (
            <div className={styles.profileAvatarChips}>
              {avatarExtraRoles.map((r) => (
                <span key={r} className={styles.profileAvatarChip}>{r}</span>
              ))}
            </div>
          )}
          <div className={styles.profileAvatarBtns}>
            <button
              type="button"
              className={styles.profileAvatarUploadBtn}
              onClick={handlePhotoClick}
              disabled={isSavingAvatar}
            >
              <FiUploadCloud aria-hidden="true" />
              Upload photo
            </button>
            {hasStoredAvatar && !hasPendingAvatar && (
              <button
                type="button"
                className={styles.profileAvatarRemoveBtn}
                onClick={onAvatarRemove}
                disabled={isSavingAvatar}
                title="Remove profile photo"
              >
                <FiTrash2 aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
          <p className={styles.profileAvatarHint}>JPG, PNG or WEBP · max 2 MB</p>
        </div>
      </div>

      <input
        ref={fileInputRef}
        id="profile-avatar-file"
        type="file"
        accept="image/*"
        className={styles.profileHeaderFileInput}
        onChange={(event) => {
          onAvatarFileChange(event);
          setIsPickerOpen(true);
        }}
      />

      {/* ── Pending photo confirmation ────────────────── */}
      {hasPendingAvatar && (
        <div className={styles.profileAvatarPending}>
          <span className={styles.profileAvatarPendingText}>
            New photo selected — review and save to apply.
          </span>
          <div className={styles.profileAvatarPendingBtns}>
            <button
              type="button"
              className={styles.bsPrimaryBtn}
              onClick={handleSavePhoto}
              disabled={isSavingAvatar}
            >
              {isSavingAvatar ? <FiUploadCloud aria-hidden="true" /> : <FiCheck aria-hidden="true" />}
              {isSavingAvatar ? 'Saving…' : 'Save photo'}
            </button>
            <button
              type="button"
              className={styles.bsSecondaryBtn}
              onClick={handleDiscard}
              disabled={isSavingAvatar}
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {avatarError && <p className={styles.profileAvatarError}>{avatarError}</p>}

      {/* ── Profile fields form ───────────────────────── */}
      <form className={styles.bsBody} onSubmit={onSubmit}>
        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="profile-email">Email</label>
            <input id="profile-email" className={styles.bsInput} value={profile?.email || ''} disabled readOnly />
          </div>
          <div className={styles.bsField}>
            <span className={styles.bsLabel}>Role</span>
            <div className={styles.profileRoleChecks} role="group" aria-label="Account roles">
              {roleOptions.map((role) => (
                <label key={role} className={styles.profileRoleCheck}>
                  <input
                    type="checkbox"
                    checked={activeRoles.has(role)}
                    readOnly
                    disabled
                  />
                  <span>{formatRoleLabel(role)}</span>
                </label>
              ))}
            </div>
            <span className={styles.bsHint}>Role permissions are managed by administrators.</span>
          </div>
        </div>

        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="profile-display-name">Display name</label>
            <input
              id="profile-display-name"
              className={styles.bsInput}
              value={form.display_name}
              onChange={(event) => onFieldChange('display_name', event.target.value)}
              maxLength={100}
            />
          </div>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="profile-phone">Phone</label>
            <input
              id="profile-phone"
              className={styles.bsInput}
              value={form.phone}
              onChange={(event) => onFieldChange('phone', event.target.value)}
              maxLength={32}
            />
          </div>
        </div>

        <div className={styles.bsField}>
          <label className={styles.bsLabel} htmlFor="profile-timezone">Timezone</label>
          <select
            id="profile-timezone"
            className={styles.bsSelect}
            value={form.timezone}
            onChange={(event) => onFieldChange('timezone', event.target.value)}
          >
            {timezoneOptions.map((timezone) => (
              <option key={timezone} value={timezone}>
                {timezone}
              </option>
            ))}
          </select>
        </div>

        {saveProfileError ? <p className={styles.message}>{saveProfileError}</p> : null}
        {saveProfileMessage ? <p className={styles.message}>{saveProfileMessage}</p> : null}

        <div className={`${styles.bsFormActions} ${styles.profileAccountActions}`}>
          <button type="submit" className={styles.bsPrimaryBtn} disabled={isSavingProfile}>
            <FiSave aria-hidden="true" />
            {isSavingProfile ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      </form>
    </section>
  );
}
