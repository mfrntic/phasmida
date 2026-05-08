'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FiChevronDown, FiHome, FiLogOut, FiUser } from 'react-icons/fi';
import { useAuth } from '@/lib/use-auth';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';
import styles from '../portal.module.css';

function resolveAvatarUrl(avatarUrl, coreApiBaseUrl) {
  if (!avatarUrl) return '';
  if (avatarUrl.startsWith('data:image/')) return avatarUrl;
  if (/^https?:\/\//.test(avatarUrl)) return avatarUrl;
  if (!coreApiBaseUrl) return avatarUrl;
  return `${coreApiBaseUrl}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
}

export default function PortalUserMenu() {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openPathname, setOpenPathname] = useState(pathname);

  const isOpen = open && openPathname === pathname;

  useEffect(() => {
    function onDocumentClick(event) {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest('[data-portal-user-menu]')) {
        setOpen(false);
      }
    }
    function onEscape(event) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  function onToggle(event) {
    event.stopPropagation();
    setOpenPathname(pathname);
    setOpen((prev) => !prev);
  }

  function onSignOut() {
    auth.logout();
    setOpen(false);
    router.push('/login');
  }

  const email = auth.user?.email || 'Account';
  const coreApiBaseUrl = getCoreApiBaseUrl();
  const avatarSrc = resolveAvatarUrl(auth.user?.avatar_url || '', coreApiBaseUrl);

  return (
    <div className={styles.userMenuWrap} data-portal-user-menu>
      <button
        type="button"
        className={styles.userMenuTrigger}
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Open user menu"
      >
        {avatarSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarSrc} alt="" className={styles.userMenuAvatarImg} aria-hidden="true" />
        ) : (
          <FiUser aria-hidden="true" className={styles.userMenuAvatar} />
        )}
        <span className={styles.userNameText}>{email}</span>
        <FiChevronDown
          aria-hidden="true"
          className={`${styles.userMenuChevron} ${isOpen ? styles.userMenuChevronOpen : ''}`}
        />
      </button>
      {isOpen ? (
        <div className={styles.userDropdown} role="menu" aria-label="User menu">
          <Link href="/" role="menuitem" className={styles.userDropdownItem} onClick={() => setOpen(false)}>
            <FiHome aria-hidden="true" className={styles.userDropdownIcon} />
            Back to site
          </Link>
          <Link href="/portal/profile" role="menuitem" className={styles.userDropdownItem} onClick={() => setOpen(false)}>
            <FiUser aria-hidden="true" className={styles.userDropdownIcon} />
            My Profile
          </Link>
          <div className={styles.userDropdownDivider} role="separator" aria-hidden="true" />
          <button type="button" role="menuitem" className={styles.userDropdownItemButton} onClick={onSignOut}>
            <FiLogOut aria-hidden="true" className={styles.userDropdownIcon} />
            Sign Out
          </button>
        </div>
      ) : null}
    </div>
  );
}
