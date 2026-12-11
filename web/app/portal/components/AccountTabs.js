'use client';

import Link from 'next/link';
import { FiKey, FiUser } from 'react-icons/fi';
import styles from '../portal.module.css';

const ACCOUNT_TABS = [
  { href: '/portal/profile', label: 'Profile', icon: FiUser },
  { href: '/portal/api-keys', label: 'API keys', icon: FiKey },
];

/** Tab row shared by the Account pages (profile and API keys). */
export default function AccountTabs({ active }) {
  return (
    <nav className={styles.probeTabs} aria-label="Account sections">
      {ACCOUNT_TABS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={`${styles.probeTab} ${active === href ? styles.probeTabActive : ''}`}
          aria-current={active === href ? 'page' : undefined}
        >
          <span className={styles.probeTabIcon}><Icon aria-hidden="true" /></span>
          <span className={styles.probeTabLabel}>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
