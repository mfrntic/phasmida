'use client';

import Image from 'next/image';
import Link from 'next/link';
import { FiBell, FiCpu, FiFeather, FiFileText, FiGlobe, FiKey, FiMonitor, FiServer, FiTool, FiUser, FiUsers } from 'react-icons/fi';
import styles from '../portal.module.css';

function navClass(pathname, href, alsoActiveFor = []) {
  const matches = (target) => (target === '/portal'
    ? pathname === target
    : pathname === target || pathname?.startsWith(`${target}/`));
  const isActive = matches(href) || alsoActiveFor.some(matches);
  return isActive ? `${styles.navItem} ${styles.navItemActive}` : styles.navItem;
}

export default function PortalSidebar({ pathname, isAdmin, isOpen, onClose }) {
  const handleNavClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 980) {
      onClose?.();
    }
  };

  const navItems = [
    // /portal is the setup guide that forwards to Biosystems once set up.
    { href: '/portal/biosystems', label: 'Biosystems', icon: FiFeather, alsoActiveFor: ['/portal'] },
    { href: '/portal/devices', label: 'Devices', icon: FiMonitor },
    { href: '/portal/alerts', label: 'Alerts', icon: FiBell },
    // Profile and API keys are one "Account" area with tabs (AccountTabs).
    { href: '/portal/profile', label: 'Account', icon: FiUser, alsoActiveFor: ['/portal/api-keys'] },
  ];

  // Administration, split into sub-groups so the list stays scannable.
  const adminGroups = [
    {
      label: 'Accounts',
      items: [
        { href: '/portal/admin/users', label: 'Users', icon: FiUsers },
        { href: '/portal/admin/api-keys', label: 'API Keys', icon: FiKey },
      ],
    },
    {
      label: 'Hardware',
      items: [
        { href: '/portal/admin/devices', label: 'Devices', icon: FiServer },
        { href: '/portal/admin/firmware', label: 'Firmware', icon: FiCpu },
        { href: '/portal/admin/scenes', label: 'RGB Scenes', icon: FiTool },
        { href: '/portal/admin/alerts', label: 'Alerts', icon: FiBell },
      ],
    },
    {
      label: 'Content',
      items: [
        { href: '/portal/admin/blog', label: 'Blog', icon: FiFileText },
      ],
    },
  ];

  return (
    <aside className={`${styles.sidebar} ${isOpen ? '' : styles.sidebarHidden}`}>
      <div className={styles.sidebarHead}>
        <div className={styles.brandLockup}>
          <div className={styles.brandMark}>
            <Image
              src="/phasmida_sticker_new.png"
              alt="Phasmida logo"
              width={42}
              height={42}
              className={styles.brandMarkImage}
            />
          </div>
          <div className={styles.brandCopy}>
            <p className={styles.brand}>Phasmida Cloud</p>
            <h1 className={styles.title}>Portal</h1>
          </div>
        </div>
      </div>

      <nav className={styles.nav}>
        <p className={styles.navSection}>My Space</p>
        {navItems.map(({ href, label, icon: Icon, alsoActiveFor }) => (
          <Link key={href} href={href} className={navClass(pathname, href, alsoActiveFor)} aria-label={label} title={label} onClick={handleNavClick}>
            <Icon aria-hidden="true" className={styles.navIcon} />
            <span className={styles.navText}>{label}</span>
          </Link>
        ))}

        {isAdmin ? (
          <>
            <p className={styles.navSection}>Administration</p>
            {adminGroups.map((group) => (
              <div key={group.label} className={styles.navGroup}>
                <p className={styles.navSubsection}>{group.label}</p>
                {group.items.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} className={navClass(pathname, href)} aria-label={label} title={label} onClick={handleNavClick}>
                    <Icon aria-hidden="true" className={styles.navIcon} />
                    <span className={styles.navText}>{label}</span>
                  </Link>
                ))}
              </div>
            ))}
          </>
        ) : null}

        <p className={styles.navSection}>Phasmida</p>
        <Link href="/" className={styles.navItem} aria-label="Public site" title="Public site" onClick={handleNavClick}>
          <FiGlobe aria-hidden="true" className={styles.navIcon} />
          <span className={styles.navText}>Public site</span>
        </Link>
      </nav>
    </aside>
  );
}