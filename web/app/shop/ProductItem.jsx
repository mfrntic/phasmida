'use client';

import { useEffect, useMemo, useState } from 'react';
import Button from '@/app/components/Button';
import { buildWaitlistHref } from '@/lib/waitlist';
import styles from './page.module.css';

function extractImageUrl(value) {
    if (typeof value === 'string') {
        return value;
    }

    if (!value || typeof value !== 'object') {
        return null;
    }

    if (typeof value.url === 'string') {
        return value.url;
    }

    if (typeof value.src === 'string') {
        return value.src;
    }

    if (typeof value.image === 'string') {
        return value.image;
    }

    return null;
}

function getProductImages(product) {
    const images = [];
    const primaryImage = extractImageUrl(product?.image);

    if (primaryImage) {
        images.push(primaryImage);
    }

    if (Array.isArray(product?.images)) {
        product.images.forEach((imageItem) => {
            const imageUrl = extractImageUrl(imageItem);
            if (imageUrl) {
                images.push(imageUrl);
            }
        });
    }

    return Array.from(new Set(images));
}

function formatPrice(product) {
    if (typeof product.price === 'number') {
        return `${product.price.toFixed(2)} ${product.currency || 'EUR'}`;
    }

    return product.priceLabel || 'Price on request';
}

function getProductCta(product) {
    if (product.waitlistOnly) {
        return {
            label: 'Join waitlist',
            variant: 'ghostDark',
            href: buildWaitlistHref({
                interestKey: `product:${String(product.sku || '').toLowerCase()}`,
                interestLabel: product.name,
                productRef: product.sku,
                source: 'shop-card',
            }),
        };
    }

    if (product.available) {
        return {
            label: 'View product',
            variant: 'primary',
            href: `/shop/${encodeURIComponent(product.sku)}`,
        };
    }

    return {
        label: 'View details',
        variant: 'ghostDark',
        href: `/shop/${encodeURIComponent(product.sku)}`,
    };
}

export default function ProductItem({ product }) {
    const productImages = useMemo(() => getProductImages(product), [product]);
    const [activeImageIndex, setActiveImageIndex] = useState(0);

    useEffect(() => {
        function resetActiveImageIndex() {
            setActiveImageIndex(0);
        }
        resetActiveImageIndex();
    }, [product?.sku]);

    const hasMultipleImages = productImages.length > 1;
    const activeImage = productImages[activeImageIndex] || null;
    const cta = getProductCta(product);

    return (
        <article className={styles.card}>
            {activeImage && (
                <div className={styles.cardImage} style={{ backgroundImage: `url(${activeImage})` }}>
                    {hasMultipleImages && (
                        <div className={styles.imageThumbnailsContainer}>
                            {productImages.map((imgUrl, index) => (
                                <button
                                    key={`thumb-${index}`}
                                    type="button"
                                    className={`${styles.imageThumbnail} ${index === activeImageIndex ? styles.imageThumbnailActive : ''}`}
                                    onClick={() => setActiveImageIndex(index)}
                                    aria-label={`View image ${index + 1} of ${productImages.length}`}
                                    aria-current={index === activeImageIndex}
                                    style={{ backgroundImage: `url(${imgUrl})` }}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}
            <div className={styles.cardContent}>
                <p className={styles.cardSku}>{product.sku}</p>
                <h3 className={styles.cardTitle}>{product.name}</h3>
                <p className={styles.cardDescription}>{product.longDescription || product.description}</p>
                <div className={styles.cardFooter}>
                    <span className={styles.price}>{formatPrice(product)}</span>
                    <Button href={cta.href} variant={cta.variant} size="sm">
                        {cta.label}
                    </Button>
                </div>
            </div>
        </article>
    );
}
