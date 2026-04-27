'use client';

import Image from 'next/image';
import Link from 'next/link';
import Button from '@/app/components/Button';
import { footerNavigation } from '@/app/components/navigation';
import styles from '@/app/page.module.css';

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.footerGrid}>
          <div>
            <Link href="/" className={styles.wordmark}>
              <Image src="/phasmida_sticker_new.png" alt="Phasmida logo" width={36} height={36} className={styles.wordmarkImage} />
              Phasmida
            </Link>
            <p style={{ marginTop: 10 }}>Smart terrarium monitoring, rooted in ecology.</p>
          </div>

          <div>
            <h4 className={styles.footerTitle}>Explore</h4>
            {footerNavigation.explore.map((link) => (
              <Link key={link.href} href={link.href} className={styles.footerLink}>
                {link.label}
              </Link>
            ))}
          </div>

          <div>
            <h4 className={styles.footerTitle}>Developers</h4>
            <Button variant="ghostLight" size="sm" href="/developers">
              API Docs
            </Button>
          </div>

          <div>
            <h4 className={styles.footerTitle}>Company</h4>
            {footerNavigation.company.map((link) => (
              <Link key={link.href} href={link.href} className={styles.footerLink}>
                {link.label}
              </Link>
            ))}
          </div>
        </div>
        <div className={styles.footerBottom}>Copyright 2026 Phasmida Exotics. All rights reserved.</div>
      </div>
    </footer>
  );
}
