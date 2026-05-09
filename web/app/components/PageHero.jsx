'use client';

import styles from './PageHero.module.css';

export default function PageHero({ eyebrow, title, imageUrl }) {
  const heroStyle = imageUrl ? { '--hero-image-url': `url(${imageUrl})` } : {};

  return (
    <section className={styles.pageHero} style={heroStyle}>
      <div className={styles.pageHeroMedia} />
      <div className={styles.pageHeroContent}>
        {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
        {title && <h1 className={styles.pageHeroTitle}>{title}</h1>}
      </div>
    </section>
  );
}
