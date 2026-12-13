'use client';

import Link from 'next/link';
import { FiChevronDown, FiGrid, FiLogIn, FiLogOut, FiSettings, FiUser } from 'react-icons/fi';
import { MdCloudOff } from 'react-icons/md';
import Button from '@/app/components/Button';
import styles from '@/app/page.module.css';

export default function HeaderAuthControls({
  showSignedInState,
  coreApiAvailable,
  userEmail,
  isUserMenuOpen,
  onToggleUserMenu,
  onSignOut,
}) {
  if (showSignedInState) {
    return (
      <>
      <Button href="/portal" variant="primary" size="sm" icon={FiGrid} className={styles.headerDashboardBtn}>
        Dashboard
      </Button>
      <div className={styles.userMenuWrap} data-user-menu>
        <button
          type="button"
          className={styles.userMenuTrigger}
          onClick={onToggleUserMenu}
          aria-haspopup="menu"
          aria-expanded={isUserMenuOpen}
          aria-label="Open user menu"
        >
          <FiUser aria-hidden="true" />
          <span className={styles.userNameText}>{userEmail}</span>
          <FiChevronDown
            aria-hidden="true"
            className={`${styles.userMenuChevron} ${isUserMenuOpen ? styles.userMenuChevronOpen : ''}`}
          />
        </button>
        {isUserMenuOpen ? (
          <div className={styles.userDropdown} role="menu" aria-label="User menu">
            <Link href="/portal" role="menuitem" className={styles.userDropdownItem}>
              <FiSettings aria-hidden="true" className={styles.userDropdownIcon} />
              Smart Cloud Dashboard
            </Link>
            <div className={styles.userDropdownDivider} role="separator" aria-hidden="true" />
            <button type="button" role="menuitem" className={styles.userDropdownItemButton} onClick={onSignOut}>
              <FiLogOut aria-hidden="true" className={styles.userDropdownIcon} />
              Sign Out
            </button>
          </div>
        ) : null}
      </div>
      </>
    );
  }

  if (coreApiAvailable) {
    return (
      <Button href="/login" variant="primary" size="sm" icon={FiLogIn} className={styles.headerLoginBtn}>
        Sign in
      </Button>
    );
  }

  return (
    <div className={styles.availabilityWrap}>
      <button
        type="button"
        className={styles.statusIndicator}
        aria-label="Smart Cloud is currently unavailable"
        aria-describedby="smart-cloud-status-tooltip"
      >
        <MdCloudOff aria-hidden="true" />
        <span>Smart Cloud</span>
      </button>
      <span id="smart-cloud-status-tooltip" role="tooltip" className={styles.statusTooltip}>
        Smart Cloud is currently unavailable. Sign in appears here only when the service is enabled.
      </span>
    </div>
  );
}