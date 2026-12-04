'use client';

import Image from 'next/image';
import Link from 'next/link';
import { FiFeather, FiFileText, FiGlobe, FiGrid, FiKey, FiMonitor, FiPackage, FiServer, FiTool, FiUser, FiUsers } from 'react-icons/fi';
import styles from '../portal.module.css';

function navClass(pathname, href) {
  const isActive = href === '/portal' ? pathname === href : pathname === href || pathname?.startsWith(`${href}/`);
  return isActive ? `${styles.navItem} ${styles.navItemActive}` : styles.navItem;
}

export default function PortalSidebar({ pathname, isAdmin, isOpen, onClose }) {
  const handleNavClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 980) {
      onClose?.();
    }
  };

  const navItems = [
    { href: '/portal', label: 'Dashboard', icon: FiGrid },
    { href: '/portal/biosystems', label: 'My Biosystems', icon: FiFeather },
    { href: '/portal/devices', label: 'My Devices', icon: FiMonitor },
    { href: '/portal/profile', label: 'My Profile', icon: FiUser },
    { href: '/portal/api-keys', label: 'API Keys', icon: FiKey },
  ];

  const adminItems = [
    { href: '/portal/admin/users', label: 'All Users', icon: FiUsers },
    { href: '/portal/admin/api-keys', label: 'All API Keys', icon: FiKey },
    { href: '/portal/admin/devices', label: 'All Devices', icon: FiServer },
    { href: '/portal/admin/scenes', label: 'RGB Scene Builder', icon: FiTool },
    { href: '/portal/admin/blog', label: 'Blog CMS', icon: FiFileText },
    { href: '/portal/admin/products', label: 'Products CMS', icon: FiPackage },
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
        {navItems.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={navClass(pathname, href)} aria-label={label} title={label} onClick={handleNavClick}>
            <Icon aria-hidden="true" className={styles.navIcon} />
            <span className={styles.navText}>{label}</span>
          </Link>
        ))}

        {isAdmin ? <p className={styles.navSection}>Administration</p> : null}
        {isAdmin ? adminItems.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={navClass(pathname, href)} aria-label={label} title={label} onClick={handleNavClick}>
            <Icon aria-hidden="true" className={styles.navIcon} />
            <span className={styles.navText}>{label}</span>
          </Link>
        )) : null}

        <p className={styles.navSection}>Phasmida</p>
        <Link href="/" className={styles.navItem} aria-label="Public site" title="Public site" onClick={handleNavClick}>
          <FiGlobe aria-hidden="true" className={styles.navIcon} />
          <span className={styles.navText}>Public site</span>
        </Link>
      </nav>
    </aside>
  );
}