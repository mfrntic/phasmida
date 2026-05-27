"use client";

import Button from '@/app/components/Button';
import { FaDiscord } from 'react-icons/fa6';
import styles from './Hero.module.css';

export default function Hero({
  id = 'home',
  eyebrow = 'AN ENTHUSIAST PROJECT — A SMART CLOUD FOR EVERYONE',
  title = 'A Smart Cloud Built by Keepers, Open to Everyone.',
  subtitle = 'We are a small crew of terrarium nerds and developers building a friendly, open cloud for every keeper — hobbyist, breeder, classroom or tinkerer. Free API keys to get you started. All we ask is a hello.',
  primaryCta = { label: 'Explore Smart Cloud', href: '/smartcloud' },
  secondaryCta = { label: 'Get a Free API Key', href: '/register' },
}) {
  const secondaryIcon = secondaryCta?.iconName === 'discord' ? FaDiscord : secondaryCta?.icon;

  return (
    <section className={styles.hero} id={id}>
      <div className={styles.heroMedia} />
      <div className={styles.container}>
        <div className={styles.heroContent}>
          {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
          {title && <h1 className={styles.heroTitle}>{title}</h1>}
          {subtitle && <p className={styles.heroSub}>{subtitle}</p>}
          {(primaryCta || secondaryCta) && (
            <div className={styles.heroCta}>
              {primaryCta && (
                <Button variant="primary" size="lg" href={primaryCta.href}>
                  {primaryCta.label}
                </Button>
              )}
              {secondaryCta && (
                <Button
                  variant="ghostLight"
                  size="lg"
                  href={secondaryCta.href}
                  icon={secondaryIcon}
                  iconClassName={styles.heroCtaIcon}
                >
                  {secondaryCta.label}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
