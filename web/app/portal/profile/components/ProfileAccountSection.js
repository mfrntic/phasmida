import { FiSave } from 'react-icons/fi';
import styles from '../../portal.module.css';

export default function ProfileAccountSection({
  profile,
  form,
  onFieldChange,
  onSubmit,
  isSavingProfile,
  saveProfileError,
  saveProfileMessage,
}) {
  return (
    <section className={`${styles.bsForm} ${styles.profileAccountSection}`}>
      <header className={styles.bsFormHeader}>
        <div className={styles.bsFormHeaderTitle}>
          <span className={styles.bsFormHeaderEyebrow}>Account</span>
          <span className={styles.bsFormHeaderHint}>Edit your core profile information.</span>
        </div>
      </header>

      <form className={styles.bsBody} onSubmit={onSubmit}>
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

        <div className={styles.bsRow2}>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="profile-locale">Locale</label>
            <input
              id="profile-locale"
              className={styles.bsInput}
              value={form.locale}
              onChange={(event) => onFieldChange('locale', event.target.value)}
              maxLength={20}
            />
          </div>
          <div className={styles.bsField}>
            <label className={styles.bsLabel} htmlFor="profile-timezone">Timezone</label>
            <input
              id="profile-timezone"
              className={styles.bsInput}
              value={form.timezone}
              onChange={(event) => onFieldChange('timezone', event.target.value)}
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
  );
}
