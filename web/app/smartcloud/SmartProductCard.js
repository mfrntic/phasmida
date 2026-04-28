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

export default function SmartProductCard({
  product,
  variant = 'compact',
  cta,
  defaultBadge,
}) {
  const [activeTab, setActiveTab] = useState(TABS.DESCRIPTION);
  const isRail = variant === 'rail';

  const hasFeatures = Array.isArray(product.bullets) && product.bullets.length > 0;
  const hasSpecs = Array.isArray(product.specs) && product.specs.length > 0;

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

  const isFeatured = variant === 'featured';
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
          <p className={`${styles.gadgetDesc} ${styles.railProductDesc}`}>{truncateText(product.desc, 100)}</p>
          <div className={styles.railProductFooter}>
            <p className={styles.gadgetPrice}>From {product.price}</p>
            {product.href ? (
              <Button variant="ghostLight" size="sm" href={product.href}>
                View product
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
            <p className={styles.coreCardPrice}>From {product.price}</p>
            {cta ? (
              <Button variant={cta.variant || 'primary'} size={cta.size || 'md'} href={cta.href || '/shop'}>
                {cta.label || 'Get Product'}
              </Button>
            ) : null}
          </div>
        ) : (
          <p className={styles.gadgetPrice}>From {product.price}</p>
        )}
      </div>
    </article>
  );
}
