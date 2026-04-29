'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { FiChevronDown, FiLogIn, FiUser } from 'react-icons/fi';
import { MdCloudOff } from 'react-icons/md';
import Button from '@/app/components/Button';
import { clearClientAuthSession, getClientAuthEventName, getClientAuthSession } from '@/lib/client-auth';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';
import { navigationConfig } from '@/app/components/navigation';
import styles from '@/app/page.module.css';

export default function Header() {
  const pathname = usePathname();
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [authSession, setAuthSession] = useState(null);
  const { coreApiAvailable } = useCoreApiAvailability({ pollIntervalMs: 60000 });

  useEffect(() => {
    function onScroll() {
      setHeaderScrolled(window.scrollY > 24);
    }

    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    function syncAuthSession() {
      setAuthSession(getClientAuthSession());
    }

    syncAuthSession();
    const authEventName = getClientAuthEventName();
    window.addEventListener('storage', syncAuthSession);
    window.addEventListener(authEventName, syncAuthSession);

    return () => {
      window.removeEventListener('storage', syncAuthSession);
      window.removeEventListener(authEventName, syncAuthSession);
    };
  }, []);

  useEffect(() => {
    setUserMenuOpen(false);
  }, [pathname, mobileOpen]);

  useEffect(() => {
    function onDocumentClick(event) {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest('[data-user-menu]')) {
        setUserMenuOpen(false);
      }
    }

    function onEscape(event) {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
      }
    }

    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  function closeMobileMenu() {
    setMobileOpen(false);
  }

  function onSignOut() {
    clearClientAuthSession();
    setUserMenuOpen(false);
    setMobileOpen(false);
    window.location.href = '/';
  }

  function onToggleUserMenu(event) {
    event.stopPropagation();
    setUserMenuOpen((prev) => !prev);
  }

  const showSignedInState = Boolean(authSession);

  return (
    <>
      <header className={`${styles.header} ${headerScrolled ? styles.headerScrolled : ''}`}>
        <div className={`${styles.container} ${styles.headerRow}`}>
          <Link href="/" className={styles.wordmark}>
            <Image src="/phasmida_sticker_new.png" alt="Phasmida logo" width={36} height={36} className={styles.wordmarkImage} />
            Phasmida
          </Link>

          <nav className={styles.mainNav}>
            {navigationConfig.map((item) => (
              <Link 
                key={item.href} 
                href={item.href}
                className={pathname === item.href ? styles.navLinkActive : ''}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className={styles.utility}>
            <Link href="/contact">Contact</Link>
            {showSignedInState ? (
              <div className={styles.userMenuWrap} data-user-menu>
                <button
                  type="button"
                  className={styles.userMenuTrigger}
                  onClick={onToggleUserMenu}
                  aria-haspopup="menu"
                  aria-expanded={userMenuOpen}
                  aria-label="Open user menu"
                >
                  <FiUser aria-hidden="true" />
                  <span className={styles.userNameText}>{authSession.displayName}</span>
                  <FiChevronDown aria-hidden="true" className={`${styles.userMenuChevron} ${userMenuOpen ? styles.userMenuChevronOpen : ''}`} />
                </button>
                {userMenuOpen ? (
                  <div className={styles.userDropdown} role="menu" aria-label="User menu">
                    <Link href="/admin" role="menuitem" className={styles.userDropdownItem}>
                      Smart Cloud Admin
                    </Link>
                    <button type="button" role="menuitem" className={styles.userDropdownItemButton} onClick={onSignOut}>
                      Sign Out
                    </button>
                  </div>
                ) : null}
              </div>
            ) : coreApiAvailable ? (
              <Button href="/login" variant="primary" size="sm" icon={FiLogIn} className={styles.headerLoginBtn}>
                Sign in
              </Button>
            ) : (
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
            )}
          </div>

          <button className={styles.mobileMenuButton} onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <div className={`${styles.mobileDrawer} ${mobileOpen ? styles.mobileDrawerOpen : ''}`} onClick={closeMobileMenu}>
        <div className={styles.mobileDrawerPanel} onClick={(e) => e.stopPropagation()}>
          <Link href="/" className={styles.wordmark} onClick={closeMobileMenu}>
            <Image src="/phasmida_sticker_new.png" alt="Phasmida logo" width={36} height={36} className={styles.wordmarkImage} />
            Phasmida
          </Link>
          <div className={styles.mobileLinks}>
            {navigationConfig.map((item) => (
              <Link key={item.href} href={item.href} onClick={closeMobileMenu}>
                {item.label}
              </Link>
            ))}
            <Link href="/contact" onClick={closeMobileMenu}>
              Contact
            </Link>
          </div>
          {showSignedInState ? (
            <div className={styles.mobileUserMenu}>
              <div className={styles.mobileUserSummary}>
                <FiUser aria-hidden="true" />
                <span>{authSession.displayName}</span>
              </div>
              <Link href="/admin" onClick={closeMobileMenu} className={styles.mobileUserAction}>
                Smart Cloud Admin
              </Link>
              <button type="button" onClick={onSignOut} className={styles.mobileUserSignOut}>
                Sign Out
              </button>
            </div>
          ) : coreApiAvailable ? (
            <Button href="/login" variant="primary" size="md" fullWidth>
              Login to Smart Cloud
            </Button>
          ) : (
            <div className={styles.mobileStatusNote}>
              <MdCloudOff aria-hidden="true" />
              <span>Smart Cloud is currently unavailable</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

