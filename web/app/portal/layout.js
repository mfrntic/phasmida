'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import PortalSidebar from './components/PortalSidebar';
import PortalUserMenu from './components/PortalUserMenu';
import ThemeToggleIcon from './components/ThemeToggleIcon';
import styles from './portal.module.css';

const SIDEBAR_OPEN_STORAGE_KEY = 'portal_sidebar_open';

export default function PortalLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window === 'undefined') return true;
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
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    if (!auth.isLoading && !auth.isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(pathname || '/portal')}`);
    }
  }, [auth.isLoading, auth.isAuthenticated, pathname, router]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, isSidebarOpen ? '1' : '0');
    } catch {
      // Ignore storage write errors (private mode / restricted environment).
    }
  }, [isSidebarOpen]);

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
                {isSidebarOpen ? <FiChevronLeft size={16} aria-hidden="true" /> : <FiChevronRight size={16} aria-hidden="true" />}
              </button>

              <div className={styles.topbarBrand}>
              <div className={styles.topbarBrandMark}>
                <Image
                  src="/phasmida_sticker_new.png"
                  alt=""
                  width={24}
                  height={24}
                  className={styles.topbarBrandImage}
                  aria-hidden="true"
                />
              </div>
              <div className={styles.topbarBrandCopy}>
                <span className={styles.topbarBrandTitle}>Phasmida Portal</span>
                <span className={styles.topbarBrandMeta}>{isAdmin ? 'Admin workspace' : 'Live terrarium workspace'}</span>
              </div>
            </div>
            </div>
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
