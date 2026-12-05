import Button from '@/app/components/Button';
import styles from './page.module.css';

export function PricingCard({ plan }) {
  const cardClass = plan.featured
    ? `${styles.pricingCard} ${styles.pricingCardFeatured}`
    : styles.pricingCard;

  return (
    <div className={cardClass}>
      <div className={styles.pricingHeader}>
        {plan.badge && <span className={styles.pricingBadge}>{plan.badge}</span>}
        <p className={styles.pricingName}>{plan.name}</p>
        <p className={styles.pricingPrice}>
          {plan.price} <span className={styles.pricingPer}>{plan.per}</span>
        </p>
      </div>
      <div className={styles.pricingBody}>
        <ul className={styles.pricingList}>
          {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
        </ul>
        <Button variant={plan.cta.variant} size="md" href={plan.cta.href} fullWidth>
          {plan.cta.label}
        </Button>
        {plan.note && <p className={styles.pricingNote}>{plan.note}</p>}
      </div>
    </div>
  );
}

export default function PricingSection({ plans }) {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <p className={styles.sectionLabel}>PRICING</p>
        <h2 className={styles.sectionTitle}>Free. All of it.</h2>
        <p className={styles.sectionBody}>
          Smart Cloud costs nothing and has no paid tiers. You pay for hardware only,
          or flash your own. Every account gets every feature.
        </p>
        <div className={`${styles.pricingGrid} ${styles.pricingGridSingle}`}>
          {plans.map((plan) => <PricingCard key={plan.name} plan={plan} />)}
        </div>
      </div>
    </section>
  );
}
