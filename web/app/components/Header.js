'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { FiUser } from 'react-icons/fi';
import { FaDiscord } from 'react-icons/fa6';
import { MdCloudOff } from 'react-icons/md';
import Button from '@/app/components/Button';
import HeaderAuthControls from '@/app/components/HeaderAuthControls';
import { useAuth } from '@/lib/use-auth';
import { useCoreApiAvailability } from '@/lib/use-core-api-availability';
import { communityLinks, navigationConfig } from '@/app/components/navigation';
import styles from '@/app/page.module.css';

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [userMenuPathname, setUserMenuPathname] = useState(pathname);
  const { coreApiAvailable } = useCoreApiAvailability({ pollIntervalMs: 60000 });
  const isHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    function onScroll() {
      setHeaderScrolled(window.scrollY > 24);
    }

    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isUserMenuOpen = userMenuOpen && !mobileOpen && userMenuPathname === pathname;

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
    auth.logout();
    setUserMenuOpen(false);
    setMobileOpen(false);
    router.push('/');
  }

  function onToggleUserMenu(event) {
    event.stopPropagation();
    setUserMenuPathname(pathname);
    setUserMenuOpen((prev) => !prev);
  }

  const showSignedInState = isHydrated && auth.isAuthenticated && auth.user;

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
            <Button
              href={communityLinks.discord.href}
              variant="ghostLight"
              size="xs"
              className={styles.discordCta}
              icon={FaDiscord}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Join the Phasmida Discord community"
            >
              {communityLinks.discord.label}
            </Button>
            <HeaderAuthControls
              showSignedInState={showSignedInState}
              coreApiAvailable={coreApiAvailable}
              userEmail={auth.user?.email}
              isUserMenuOpen={isUserMenuOpen}
              onToggleUserMenu={onToggleUserMenu}
              onSignOut={onSignOut}
            />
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
          <Button
            href={communityLinks.discord.href}
            variant="neutral"
            size="md"
            fullWidth
            icon={FaDiscord}
            target="_blank"
            rel="noopener noreferrer"
          >
            {communityLinks.discord.label}
          </Button>
          {showSignedInState ? (
            <div className={styles.mobileUserMenu}>
              <div className={styles.mobileUserSummary}>
                <FiUser aria-hidden="true" />
                <span>{auth.user?.email}</span>
              </div>
              <Link href="/portal" onClick={closeMobileMenu} className={styles.mobileUserAction}>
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

