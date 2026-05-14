'use client';

import { useRef, useState } from 'react';
import { FiCamera, FiCheck, FiUploadCloud, FiUser, FiX } from 'react-icons/fi';
import styles from '../../portal.module.css';

export default function ProfileHeaderCard({
  profile,
  currentAvatarUrl,
  pendingAvatarDataUrl,
  isSavingAvatar,
  avatarError,
  onFileChange,
  onUpload,
  onResetSelection,
  currentPlanLabel,
}) {
  const fileInputRef = useRef(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const role = profile?.role || 'user';
  const displayName = profile?.display_name?.trim() || profile?.email || 'Phasmida member';
  const hasPending = Boolean(pendingAvatarDataUrl);
  const showEditor = isPickerOpen || hasPending || Boolean(avatarError);

  function handleChangePhotoClick() {
    setIsPickerOpen(true);
    requestAnimationFrame(() => {
      fileInputRef.current?.click();
    });
  }

  function handleCancel() {
    onResetSelection();
    setIsPickerOpen(false);
  }

  async function handleConfirmUpload() {
    await onUpload();
    setIsPickerOpen(false);
  }

  return (
    <section className={styles.profileHeaderCard}>
      <div className={styles.profileHeaderMain}>
        <div className={styles.profileHeaderIdentity}>
          <p className={styles.profileHeaderKicker}>Profile media</p>
          <p className={styles.profileHeaderEmail}>{profile?.email || ''}</p>
          <div className={styles.profileHeaderChips}>
            <span className={styles.profileHeaderChip}>{displayName}</span>
            <span className={styles.profileHeaderChip}>{role}</span>
            <span className={`${styles.profileHeaderChip} ${styles.profileHeaderChipPlan}`}>
              {currentPlanLabel} plan
            </span>
          </div>
        </div>

        <div className={styles.profileHeaderAvatarPane}>
          <button
            type="button"
            className={styles.profileHeaderAvatar}
            onClick={handleChangePhotoClick}
            aria-label="Change profile photo"
            title="Change profile photo"
          >
            {currentAvatarUrl ? (
              <img src={currentAvatarUrl} alt="Profile avatar" className={styles.profileHeaderAvatarImg} />
            ) : (
              <span className={styles.profileHeaderAvatarFallback}>
                <FiUser aria-hidden="true" />
              </span>
            )}
            <span className={styles.profileHeaderAvatarOverlay}>
              <FiCamera aria-hidden="true" />
            </span>
          </button>
          <button
            type="button"
            className={styles.profileHeaderLinkBtn}
            onClick={handleChangePhotoClick}
          >
            Upload
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        id="profile-avatar-file"
        type="file"
        accept="image/*"
        className={styles.profileHeaderFileInput}
        onChange={(event) => {
          onFileChange(event);
          setIsPickerOpen(true);
        }}
      />

      {showEditor ? (
        <div className={styles.profileHeaderEditor}>
          {avatarError ? <p className={styles.profileHeaderError}>{avatarError}</p> : null}
          {hasPending ? (
            <p className={styles.profileHeaderEditorHint}>
              New photo selected. Save to apply, or discard to keep your current avatar.
            </p>
          ) : (
            <p className={styles.profileHeaderEditorHint}>
              JPG, PNG or WEBP, up to 2MB.
            </p>
          )}
          <div className={styles.profileHeaderEditorActions}>
            <button
              type="button"
              className={styles.bsPrimaryBtn}
              onClick={handleConfirmUpload}
              disabled={!hasPending || isSavingAvatar}
            >
              {isSavingAvatar ? <FiUploadCloud aria-hidden="true" /> : <FiCheck aria-hidden="true" />}
              {isSavingAvatar ? 'Uploading…' : 'Save photo'}
            </button>
            <button
              type="button"
              className={styles.bsSecondaryBtn}
              onClick={handleCancel}
              disabled={isSavingAvatar}
            >
              <FiX aria-hidden="true" />
              Discard
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
