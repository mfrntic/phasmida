'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import styles from './page.module.css';

export default function DashboardScreenshotLightbox({ src, alt, priority = false }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        className={styles.screenshotTrigger}
        onClick={() => setOpen(true)}
        aria-label="Open dashboard screenshot in full screen"
      >
        <Image
          src={src}
          alt={alt}
          width={1400}
          height={920}
          className={styles.screenshotImage}
          priority={priority}
        />
        <span className={styles.screenshotHint}>Click to enlarge</span>
      </button>

      {open && (
        <div
          className={styles.lightboxOverlay}
          role="dialog"
          aria-modal="true"
          aria-label="Dashboard screenshot lightbox"
          onClick={() => setOpen(false)}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={() => setOpen(false)}
            aria-label="Close screenshot lightbox"
          >
            ×
          </button>
          <div
            className={styles.lightboxContent}
            onClick={(event) => event.stopPropagation()}
          >
            <Image
              src={src}
              alt={alt}
              width={1920}
              height={1260}
              className={styles.lightboxImage}
            />
          </div>
        </div>
      )}
    </>
  );
}
