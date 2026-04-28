'use client';

import { useMemo, useState } from 'react';
import Button from '@/app/components/Button';
import styles from './page.module.css';

const TABS = {
  DESCRIPTION: 'description',
  FEATURES: 'features',
  SPECS: 'specs',
};

function truncateText(text, maxLength = 100) {
  if (!text || text.length <= maxLength) {
    return text || '';
  }

  return `${text.slice(0, maxLength).trimEnd()}...`;
}

function getStatusBadges(product) {
  const badges = [];

  if (product.available) {
    badges.push({ label: 'Available', tone: 'success' });
  } else {
    badges.push({ label: 'Not available', tone: 'muted' });
  }

  if (product.waitlistOnly) {
    badges.push({ label: 'Waitlist only', tone: 'warn' });
  } else {
    badges.push({ label: 'Direct purchase', tone: 'info' });
  }

  return badges;
}

function getDefaultCta(product, isFeatured) {
  if (product.waitlistOnly && product.href) {
    return {
      label: 'Join waitlist',
      href: product.href,
      variant: 'ghostLight',
      size: isFeatured ? 'md' : 'sm',
    };
  }

  if (product.available && product.href) {
    return {
      label: 'View product',
      href: product.href,
      variant: 'primary',
      size: isFeatured ? 'md' : 'sm',
    };
  }

  if (product.href) {
    return {
      label: 'View details',
      href: product.href,
      variant: 'ghostLight',
      size: isFeatured ? 'md' : 'sm',
    };
  }

  return null;
}

export default function SmartProductCard({
  product,
  variant = 'compact',
  cta,
  defaultBadge,
}) {
  const [activeTab, setActiveTab] = useState(TABS.DESCRIPTION);
  const isRail = variant === 'rail';
  const isFeatured = variant === 'featured';

  const hasFeatures = Array.isArray(product.bullets) && product.bullets.length > 0;
  const hasSpecs = Array.isArray(product.specs) && product.specs.length > 0;
  const statusBadges = getStatusBadges(product);
  const resolvedCta = cta || getDefaultCta(product, isFeatured);

  const availableTabs = useMemo(() => {
    const tabs = [{ id: TABS.DESCRIPTION, label: 'Product Description' }];
    if (hasFeatures) {
      tabs.push({ id: TABS.FEATURES, label: 'Features' });
    }
    if (hasSpecs) {
      tabs.push({ id: TABS.SPECS, label: 'Tech Specs' });
    }
    return tabs;
  }, [hasFeatures, hasSpecs]);

  const articleClass = isFeatured ? styles.coreCard : styles.gadgetCard;
  const bodyClass = isFeatured ? styles.coreCardBody : styles.gadgetBody;
  const imageClass = isFeatured ? styles.coreCardImage : styles.gadgetImage;

  const titleClass = isFeatured ? styles.coreCardName : styles.gadgetName;
  const skuClass = isFeatured ? styles.coreCardSku : styles.gadgetSku;
  const descClass = isFeatured ? styles.coreCardDesc : styles.gadgetDesc;

  if (isRail) {
    return (
      <article className={`${styles.gadgetCard} ${styles.railProductCard}`}>
        <div className={styles.gadgetImage} style={{ backgroundImage: `url(${product.img})` }} />
        <div className={styles.gadgetBody}>
          <p className={styles.gadgetSku}>{product.sku}</p>
          <h3 className={styles.gadgetName}>{product.name}</h3>
          <div className={styles.productStatusBadges}>
            {statusBadges.map((badge) => (
              <span
                key={`${product.sku}-${badge.label}`}
                className={`${styles.productStatusBadge} ${styles[`productStatusBadge${badge.tone[0].toUpperCase()}${badge.tone.slice(1)}`]}`}
              >
                {badge.label}
              </span>
            ))}
          </div>
          <p className={`${styles.gadgetDesc} ${styles.railProductDesc}`}>{truncateText(product.desc, 100)}</p>
          <div className={styles.railProductFooter}>
            <div className={styles.productPriceBlock}>
              <span className={styles.productPriceLabel}>Regular price</span>
              <p className={styles.gadgetPrice}>{product.price}</p>
            </div>
            {resolvedCta ? (
              <Button variant={resolvedCta.variant || 'ghostLight'} size={resolvedCta.size || 'sm'} href={resolvedCta.href || '/shop'}>
                {resolvedCta.label || 'View product'}
              </Button>
            ) : null}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className={articleClass}>
      <div className={imageClass} style={{ backgroundImage: `url(${product.img})` }} />
      <div className={bodyClass}>
        {isFeatured ? (
          <div className={styles.coreCardHeader}>
            <span className={styles.coreCardBadge}>{product.badge || defaultBadge || 'REQUIRED · ONE PER TERRARIUM'}</span>
            <p className={skuClass}>{product.sku}</p>
          </div>
        ) : (
          <p className={skuClass}>{product.sku}</p>
        )}

        <h3 className={titleClass}>{product.name}</h3>
        {isFeatured && product.tagline ? <p className={styles.coreCardTagline}>{product.tagline}</p> : null}
        <div className={styles.productStatusBadges}>
          {statusBadges.map((badge) => (
            <span
              key={`${product.sku}-${badge.label}`}
              className={`${styles.productStatusBadge} ${styles[`productStatusBadge${badge.tone[0].toUpperCase()}${badge.tone.slice(1)}`]}`}
            >
              {badge.label}
            </span>
          ))}
        </div>

        <div className={styles.productTabs} role="tablist" aria-label={`${product.name} content tabs`}>
          {availableTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`${styles.productTab} ${isActive ? styles.productTabActive : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className={styles.productTabPanel}>
          {activeTab === TABS.DESCRIPTION && <p className={descClass}>{product.desc}</p>}

          {activeTab === TABS.FEATURES && hasFeatures && (
            <ul className={isFeatured ? styles.coreCardList : styles.gadgetList}>
              {product.bullets.map((bullet, index) => <li key={`${product.sku}-bullet-${index}`}>{bullet}</li>)}
            </ul>
          )}

          {activeTab === TABS.SPECS && hasSpecs && (
            <dl className={isFeatured ? styles.coreCardSpecs : styles.gadgetSpecs}>
              {product.specs.map((spec, index) => (
                <div className={isFeatured ? styles.coreCardSpecRow : styles.gadgetSpecRow} key={`${product.sku}-spec-${index}`}>
                  <dt className={isFeatured ? styles.coreCardSpecLabel : undefined}>{spec.label}</dt>
                  <dd className={isFeatured ? styles.coreCardSpecValue : undefined}>{spec.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {isFeatured ? (
          <div className={styles.coreCardFooter}>
            <div className={styles.productPriceBlock}>
              <span className={styles.productPriceLabel}>Regular price</span>
              <p className={styles.coreCardPrice}>{product.price}</p>
            </div>
            {resolvedCta ? (
              <Button variant={resolvedCta.variant || 'primary'} size={resolvedCta.size || 'md'} href={resolvedCta.href || '/shop'}>
                {resolvedCta.label || 'Get Product'}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className={styles.productPriceBlock}>
            <span className={styles.productPriceLabel}>Regular price</span>
            <p className={styles.gadgetPrice}>{product.price}</p>
          </div>
        )}
      </div>
    </article>
  );
}
