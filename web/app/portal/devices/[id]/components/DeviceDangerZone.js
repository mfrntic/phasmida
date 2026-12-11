'use client';

import { settingsStyles as st } from '../../../components/SettingsList';

/** One-line bar of destructive actions; each opens its own confirmation. */
export default function DeviceDangerZone({
  isClaimed,
  isClaimMutating,
  onClaimToggle,
  canUnassign,
  isUnassignMutating,
  onUnassignOpen,
  canUnbind,
  isUnbindMutating,
  onUnbindOpen,
}) {
  if (!isClaimed && !canUnassign && !canUnbind) return null;

  return (
    <section className={st.dangerBar} aria-label="Danger zone">
      <span className={st.dangerLabel}>Danger zone</span>
      {canUnassign ? (
        <button
          type="button"
          className={`${st.button} ${st.buttonDanger}`}
          onClick={onUnassignOpen}
          disabled={isUnassignMutating}
          title="Detaches the device from its biosystem; it stays on your account."
        >
          {isUnassignMutating ? 'Removing…' : 'Remove from biosystem'}
        </button>
      ) : null}
      {canUnbind ? (
        <button
          type="button"
          className={`${st.button} ${st.buttonDanger}`}
          onClick={onUnbindOpen}
          disabled={isUnbindMutating}
          title="Clears the MAC binding so the firmware can bind again on its next connection."
        >
          {isUnbindMutating ? 'Resetting…' : 'Reset hardware binding'}
        </button>
      ) : null}
      {isClaimed ? (
        <button
          type="button"
          className={`${st.button} ${st.buttonDanger}`}
          onClick={onClaimToggle}
          disabled={isClaimMutating}
          title="Removes the device from your account so it can be claimed by another user."
        >
          {isClaimMutating ? 'Releasing…' : 'Release ownership'}
        </button>
      ) : null}
    </section>
  );
}
