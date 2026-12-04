'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { FiChevronLeft, FiChevronRight, FiMenu, FiX } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import PortalSidebar from './components/PortalSidebar';
import PortalUserMenu from './components/PortalUserMenu';
import ThemeToggleIcon from './components/ThemeToggleIcon';
import AlertsBell from './components/AlertsBell';
import styles from './portal.module.css';

const SIDEBAR_OPEN_STORAGE_KEY = 'portal_sidebar_open';

export default function PortalLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window === 'undefined') return true;
    // On mobile, always start closed regardless of saved preference.
    if (window.innerWidth < 980) return false;
    try {
      const stored = window.localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY);
      if (stored === '1') return true;
      if (stored === '0') return false;
    } catch {
      // Ignore storage read errors (private mode / restricted environment).
    }
    return true;
  });
  const isHydrated = useSyncExternalStore(
    () => () => { },
    () => true,
    () => false
  );

  useEffect(() => {
    if (!auth.isLoading && !auth.isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(pathname || '/portal')}`);
    }
  }, [auth.isLoading, auth.isAuthenticated, pathname, router]);

  useEffect(() => {
    // Keep desktop preference stable: mobile auto-close should not overwrite it.
    if (window.innerWidth < 980) return;
    try {
      window.localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, isSidebarOpen ? '1' : '0');
    } catch {
      // Ignore storage write errors (private mode / restricted environment).
    }
  }, [isSidebarOpen]);

  // Body scroll lock: prevent background scroll when sidebar is open on mobile.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isMobile = window.innerWidth < 980;
    if (isMobile && isSidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isSidebarOpen]);

  // Auto-close sidebar when viewport is resized to mobile width.
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 980) setIsSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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
        {isSidebarOpen ? (
          <div
            className={styles.sidebarBackdrop}
            onClick={() => setIsSidebarOpen(false)}
            aria-hidden="true"
          />
        ) : null}
        <PortalSidebar
          pathname={pathname}
          isAdmin={isAdmin}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />

        <div className={`${styles.main} ${isSidebarOpen ? styles.mainWithSidebar : styles.mainWithoutSidebar}`}>
          <header className={styles.topbar}>
            <div className={styles.topbarLead}>
              <button
                type="button"
                className={`${styles.iconGhostButton} ${styles.sidebarToggle} ${styles.topbarSidebarToggle}`}
                onClick={() => setIsSidebarOpen((value) => !value)}
                aria-label={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
                title={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
                aria-pressed={isSidebarOpen}
              >
                <span className={styles.toggleIconDesktop} aria-hidden="true">
                  {isSidebarOpen ? <FiChevronLeft size={16} /> : <FiChevronRight size={16} />}
                </span>
                <span className={styles.toggleIconMobile} aria-hidden="true">
                  {isSidebarOpen ? <FiX size={16} /> : <FiMenu size={16} />}
                </span>
              </button>

              <Link href="/" className={`${styles.topbarBrand} ${styles.topbarBrandLink}`} title="Go to public site">
                <div className={styles.topbarBrandCopy}>
                  <span className={styles.topbarBrandTitle}>Phasmida Portal</span>
                  <span className={styles.topbarBrandMeta}>{isAdmin ? 'Admin workspace' : 'Live terrarium workspace'}</span>
                </div>
              </Link>
            </div>
            <div className={styles.topbarActions}>
              <AlertsBell />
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
