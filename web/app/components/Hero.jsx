import Button from '@/app/components/Button';
import ProtoModal from '@/app/components/ProtoModal';
import styles from './Hero.module.css';

export default function Hero({
  id = 'home',
  eyebrow = 'SMART CLOUD — FOR SERIOUS KEEPERS',
  title = 'One Smart Cloud. For Every Terrarium You Keep.',
  subtitle = 'A software studio building the dashboard, alerts and history layer your collection deserves. Reachable from any browser or phone. Backed by our own hardware - because nobody else made it right.',
  primaryCta = { label: 'Explore Smart Cloud', href: '/smartcloud' },
  secondaryCta = { label: 'Shop Bio & Smart Products', href: '/shop' },
}) {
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
                <ProtoModal
                  label={secondaryCta.label}
                  target={secondaryCta.target}
                  variant="ghostLight"
                  size="lg"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
