'use client';

import { useEffect, useState } from 'react';
import styles from './TrustBarSection.module.css';

/* ---------- Default icons ---------- */
const IconEU = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d="M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4" />
  </svg>
);

const IconFirmware = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="7" y="7" width="10" height="10" rx="1" />
    <path d="M7 9H3M7 12H3M7 15H3M17 9h4M17 12h4M17 15h4M9 7V3M12 7V3M15 7V3M9 17v4M12 17v4M15 17v4" />
  </svg>
);

const IconCheck = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <path d="M22 4 12 14.01l-3-3" />
  </svg>
);

const IconChat = () => (
  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  </svg>
);

const defaultItems = [
  { icon: <IconEU />, title: 'Made in the EU', body: 'Designed, assembled and shipped from within the EU.' },
  { icon: <IconFirmware />, title: 'Phasmida firmware', body: 'Our own software. No third-party cloud lock-in.' },
  { icon: <IconCheck />, title: 'Tested before shipping', body: 'Each device runs through our bench before it leaves.' },
  { icon: <IconChat />, title: 'Talk to the makers', body: 'Support replies come from the people who built it.' },
];

export default function TrustBarSection({ items = defaultItems, interval = 5000 }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!items || items.length <= 1) return undefined;
    const id = setInterval(() => {
      setActive((i) => (i + 1) % items.length);
    }, interval);
    return () => clearInterval(id);
  }, [items, interval]);

  if (!items || items.length === 0) return null;

  return (
    <section className={styles.trustBar} aria-label="What we stand for">
      <div className={styles.container}>
        <div className={styles.stage}>
          {items.map((item, idx) => (
            <article
              key={item.title}
              className={`${styles.item} ${idx === active ? styles.itemActive : ''}`}
              aria-hidden={idx !== active}
            >
              <div className={styles.icon}>{item.icon}</div>
              <h3 className={styles.title}>{item.title}</h3>
              <p className={styles.body}>{item.body}</p>
            </article>
          ))}
        </div>

        {items.length > 1 && (
          <div className={styles.dots} role="tablist" aria-label="Trust highlights">
            {items.map((item, idx) => (
              <button
                key={item.title}
                type="button"
                role="tab"
                aria-selected={idx === active}
                aria-label={item.title}
                className={`${styles.dot} ${idx === active ? styles.dotActive : ''}`}
                onClick={() => setActive(idx)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
