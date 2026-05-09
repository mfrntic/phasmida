'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { FiFeather, FiFileText, FiGrid, FiMonitor, FiPackage, FiServer, FiTool, FiUser, FiUsers } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import PortalUserMenu from './components/PortalUserMenu';
import ThemeToggleIcon from './components/ThemeToggleIcon';
import styles from './portal.module.css';

function navClass(pathname, href) {
  const isActive = href === '/portal' ? pathname === href : pathname === href || pathname?.startsWith(`${href}/`);
  return isActive ? `${styles.navItem} ${styles.navItemActive}` : styles.navItem;
}

export default function PortalLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const isHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    if (!auth.isLoading && !auth.isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(pathname || '/portal')}`);
    }
  }, [auth.isLoading, auth.isAuthenticated, pathname, router]);

  if (!isHydrated || auth.isLoading) {
    return (
      <main className={styles.page}>
        <div className={styles.shell}>
          <section className={styles.content}>
            <p className={styles.message}>Loading portal...</p>
          </section>
        </div>
      </main>
    );
  }

  if (!auth.isAuthenticated) {
    return (
      <main className={styles.page}>
        <div className={styles.shell}>
          <section className={styles.content}>
            <p className={styles.message}>Redirecting to login...</p>
          </section>
        </div>
      </main>
    );
  }

  const isAdmin = auth.user?.role === 'admin';

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <p className={styles.brand}>Phasmida Cloud</p>
          <h1 className={styles.title}>Portal</h1>
          <nav className={styles.nav}>
            <p className={styles.navSection}>My Space</p>
            <Link href="/portal" className={navClass(pathname, '/portal')}>
              <FiGrid aria-hidden="true" className={styles.navIcon} />
              <span>Overview</span>
            </Link>
            <Link href="/portal/biosystems" className={navClass(pathname, '/portal/biosystems')}>
              <FiFeather aria-hidden="true" className={styles.navIcon} />
              <span>My Biosystems</span>
            </Link>
            <Link href="/portal/devices" className={navClass(pathname, '/portal/devices')}>
              <FiMonitor aria-hidden="true" className={styles.navIcon} />
              <span>My Devices</span>
            </Link>
            <Link href="/portal/profile" className={navClass(pathname, '/portal/profile')}>
              <FiUser aria-hidden="true" className={styles.navIcon} />
              <span>My Profile</span>
            </Link>

            {isAdmin ? <p className={styles.navSection}>Administration</p> : null}
            {isAdmin ? (
              <Link href="/portal/admin/users" className={navClass(pathname, '/portal/admin/users')}>
                <FiUsers aria-hidden="true" className={styles.navIcon} />
                <span>All Users</span>
              </Link>
            ) : null}
            {isAdmin ? (
              <Link href="/portal/admin/devices" className={navClass(pathname, '/portal/admin/devices')}>
                <FiServer aria-hidden="true" className={styles.navIcon} />
                <span>All Devices</span>
              </Link>
            ) : null}
            {isAdmin ? (
              <Link href="/portal/admin/scenes" className={navClass(pathname, '/portal/admin/scenes')}>
                <FiTool aria-hidden="true" className={styles.navIcon} />
                <span>RGB Scene Builder</span>
              </Link>
            ) : null}
            {isAdmin ? (
              <Link href="/portal/admin/blog" className={navClass(pathname, '/portal/admin/blog')}>
                <FiFileText aria-hidden="true" className={styles.navIcon} />
                <span>Blog CMS</span>
              </Link>
            ) : null}
            {isAdmin ? (
              <Link href="/portal/admin/products" className={navClass(pathname, '/portal/admin/products')}>
                <FiPackage aria-hidden="true" className={styles.navIcon} />
                <span>Products CMS</span>
              </Link>
            ) : null}
          </nav>
        </aside>

        <div className={styles.main}>
          <header className={styles.topbar}>
            <p className={styles.userMeta}>Live workspace: {auth.user?.email} ({auth.user?.role})</p>
            <div className={styles.topbarActions}>
              <ThemeToggleIcon />
              <PortalUserMenu />
            </div>
          </header>

          <section className={styles.content}>{children}</section>
        </div>
      </div>
    </main>
  );
}
