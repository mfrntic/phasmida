import Link from 'next/link';
import { FiArrowRight, FiCheckCircle } from 'react-icons/fi';
import { PricingCard } from '@/app/smartcloud/PricingSection';
import styles from '../../portal.module.css';

const TIER_ORDER = ['free', 'keeper', 'advanced'];
const TIER_TO_PLAN_NAME = {
  free: 'Free',
  keeper: 'Hobby Keeper',
  advanced: 'Pro Keeper',
};

function findPlanByTier(plans, tierKey) {
  const name = TIER_TO_PLAN_NAME[tierKey];
  if (!name) return null;
  return plans.find((plan) => plan.name === name) || null;
}

function getNextTier(currentKey) {
  const index = TIER_ORDER.indexOf(currentKey);
  if (index === -1 || index === TIER_ORDER.length - 1) return null;
  return TIER_ORDER[index + 1];
}

export default function ProfilePlanSection({ plans, currentPlanKey, currentPlanLabel }) {
  const currentPlan = findPlanByTier(plans, currentPlanKey);
  const nextTier = getNextTier(currentPlanKey);
  const nextPlan = nextTier ? findPlanByTier(plans, nextTier) : null;

  return (
    <section className={`${styles.bsForm} ${styles.profilePlanCard}`}>
      <header className={`${styles.bsFormHeader} ${styles.profilePlanHeader}`}>
        <div className={styles.bsFormHeaderTitle}>
          <span className={styles.bsFormHeaderEyebrow}>Your plan</span>
          <span className={styles.profilePlanHeading}>
            You’re on <span className={styles.profilePlanHeadingAccent}>{currentPlanLabel}</span>
          </span>
          <span className={styles.bsFormHeaderHint}>
            {nextPlan
              ? 'A quiet nudge — here’s what unlocks next when you’re ready.'
              : 'You’re all-in. Manage your subscription anytime.'}
          </span>
        </div>
        <Link href="/smartcloud" className={styles.profilePlanCompareLink}>
          Compare all plans
          <FiArrowRight aria-hidden="true" />
        </Link>
      </header>

      <div className={`${styles.bsBody} ${styles.profilePlanBody}`}>
        {currentPlan ? (
          <article className={styles.profilePlanCurrentTile}>
            <div className={styles.profilePlanCurrentTileTop}>
              <span className={styles.profilePlanCurrentBadge}>
                <FiCheckCircle aria-hidden="true" />
                Current plan
              </span>
              <p className={styles.profilePlanCurrentName}>{currentPlan.name}</p>
              <p className={styles.profilePlanCurrentPrice}>
                {currentPlan.price}
                <span className={styles.profilePlanCurrentPer}>{currentPlan.per}</span>
              </p>
            </div>
            <ul className={styles.profilePlanCurrentList}>
              {currentPlan.features.slice(0, 4).map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </article>
        ) : null}

        {nextPlan ? (
          <div className={styles.profilePlanUpsell}>
            <p className={styles.profilePlanUpsellLabel}>Suggested next step</p>
            <PricingCard plan={nextPlan} />
          </div>
        ) : (
          <div className={styles.profilePlanManage}>
            <p className={styles.profilePlanManageTitle}>Manage subscription</p>
            <p className={styles.profilePlanManageHint}>
              Update billing and invoices from Smartcloud.
            </p>
            <Link href="/smartcloud" className={styles.profilePlanManageLink}>
              Open Smartcloud
              <FiArrowRight aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
