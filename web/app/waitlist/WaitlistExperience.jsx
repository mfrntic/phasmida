'use client';

import { useEffect, useMemo, useState } from 'react';
import Button from '@/app/components/Button';
import {
    WAITLIST_TIERS,
    computeTierPrice,
    formatCurrency,
    getTier,
    normalizeInterestKey,
} from '@/lib/waitlist';
import styles from './waitlist.module.css';

const DEFAULT_INTERESTS = [
    { key: 'topic:smart-cloud', label: 'Smart Cloud' },
    { key: 'topic:pro-keeper', label: 'Pro Keeper subscription' },
    { key: 'topic:general', label: 'General Phasmida updates' },
];

const FUNDING_GOAL = 250;
const FUNDING_NOW = 73;

const FAQ_ITEMS = [
    {
        q: 'Is this a real purchase?',
        a: "No money is charged today. Reserving a tier locks in your discount and your spot in line. We will email you to confirm and collect payment when production opens.",
    },
    {
        q: 'How is this different from a normal pre-order?',
        a: "We are bootstrapping production batch by batch. Founders and Early Birds directly fund tooling and certification — that is why these tiers get better pricing than standard launch pricing.",
    },
    {
        q: 'When will it ship?',
        a: "Founders ship first, then Early Birds, then Reserve. Estimated production windows are shared in your confirmation email and updated as components arrive.",
    },
    {
        q: 'Can I change my tier later?',
        a: "Yes. Reach out to support before payment is collected and we will move you up or down a tier (subject to slot availability).",
    },
    {
        q: 'What if you do not hit the goal?',
        a: "Your spot rolls over to the next batch and your locked-in discount is preserved. You will never be charged for a product we cannot deliver.",
    },
];

function getLocaleValue() {
    if (typeof window === 'undefined') return 'en';
    const language = window.navigator.language?.toLowerCase() ?? 'en';
    return language.startsWith('hr') ? 'hr' : 'en';
}

function formatPriceDisplay(value, currency, fallbackLabel) {
    if (typeof value === 'number') {
        return formatCurrency(value, currency || 'EUR') || `${value.toFixed(2)} ${currency || 'EUR'}`;
    }
    return fallbackLabel || 'Price on request';
}

export default function WaitlistExperience({
    product,
    queryInterest,
    queryLabel,
    queryProduct,
    querySource,
    queryTier,
}) {
    const isProductLanding = Boolean(product) || queryInterest.startsWith('product:');

    const initialInterest = product
        ? `product:${String(product.sku || queryProduct || 'unknown').toLowerCase()}`
        : normalizeInterestKey(queryInterest, DEFAULT_INTERESTS[0].key);

    const initialLabel =
        (product && product.name) ||
        queryLabel ||
        DEFAULT_INTERESTS.find((item) => item.key === initialInterest)?.label ||
        'Phasmida waitlist';

    const initialTier = (() => {
        if (queryTier && WAITLIST_TIERS.some((tier) => tier.id === queryTier)) {
            return queryTier;
        }
        return isProductLanding ? 'early-bird' : 'standard';
    })();

    const [activeImage, setActiveImage] = useState(0);
    const [selectedTier, setSelectedTier] = useState(initialTier);
    const [formData, setFormData] = useState({
        fullName: '',
        email: '',
        country: '',
        consent: false,
        interestKey: initialInterest,
        interestLabel: initialLabel,
    });
    const [status, setStatus] = useState('idle');
    const [errorMessage, setErrorMessage] = useState('');
    const [result, setResult] = useState(null);

    useEffect(() => {
        function resetActiveImage() {
            setActiveImage(0);
        }
        resetActiveImage();
    }, [product?.sku]);

    const source =
        querySource || (isProductLanding ? 'product-landing' : 'waitlist-page');

    const tierPricing = useMemo(() => {
        if (!product || typeof product.price !== 'number') {
            return { tier: getTier(selectedTier), finalPrice: null, savings: 0 };
        }
        return computeTierPrice(product.price, selectedTier);
    }, [product, selectedTier]);

    const resolvedInterestLabel = isProductLanding
        ? formData.interestLabel
        : DEFAULT_INTERESTS.find((item) => item.key === formData.interestKey)?.label ||
        formData.interestLabel;

    function handleInterestChange(nextKey) {
        const normalized = normalizeInterestKey(nextKey, DEFAULT_INTERESTS[0].key);
        const nextLabel =
            DEFAULT_INTERESTS.find((item) => item.key === normalized)?.label ||
            'Phasmida waitlist';
        setFormData((prev) => ({
            ...prev,
            interestKey: normalized,
            interestLabel: nextLabel,
        }));
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setStatus('submitting');
        setErrorMessage('');

        try {
            const response = await fetch('/api/v1/forms/waitlist', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: formData.email,
                    fullName: formData.fullName,
                    country: formData.country,
                    consent: formData.consent,
                    locale: getLocaleValue(),
                    interestKey: formData.interestKey,
                    interestLabel: resolvedInterestLabel,
                    productRef: queryProduct || product?.sku || undefined,
                    source,
                    tier: selectedTier,
                }),
            });

            const payload = await response.json();

            if (!response.ok) {
                setStatus('error');
                setErrorMessage(
                    payload?.error?.message || 'Failed to join waitlist. Please try again.'
                );
                return;
            }

            setStatus('success');
            setResult(payload?.data || null);
        } catch (error) {
            console.error('Waitlist submit error:', error);
            setStatus('error');
            setErrorMessage('Network issue. Please try again in a moment.');
        }
    }

    function handleJoinAnother() {
        setStatus('idle');
        setResult(null);
        setErrorMessage('');
        setFormData((prev) => ({
            ...prev,
            consent: false,
        }));
    }

    const fundingPct = Math.min(100, Math.round((FUNDING_NOW / FUNDING_GOAL) * 100));
    const heroEyebrow = isProductLanding
        ? 'FOUNDERS PROGRAM · EARLY ACCESS'
        : 'PHASMIDA WAITLIST';
    const heroTitle = isProductLanding
        ? `Back ${product?.name || resolvedInterestLabel}`
        : 'Help us build the next chapter of Phasmida';
    const heroSubtitle = isProductLanding
        ? 'Reserve your unit, lock in founders pricing, and ship in the first production batch. No payment today — your tier and discount are held until production opens.'
        : 'Pick what you want to be notified about. We open access in small batches so every Phasmida ships finished, calibrated, and supported for years.';

    return (
        <main className={styles.page}>
            {/* HERO */}
            <section className={styles.hero}>
                <div className={styles.heroInner}>
                    <p className={styles.heroEyebrow}>{heroEyebrow}</p>
                    <h1 className={styles.heroTitle}>{heroTitle}</h1>
                    <p className={styles.heroSubtitle}>{heroSubtitle}</p>

                    <div className={styles.heroMeta}>
                        <div className={styles.metaCell}>
                            <span className={styles.metaValue}>{FUNDING_NOW}</span>
                            <span className={styles.metaLabel}>backers so far</span>
                        </div>
                        <div className={styles.metaDivider} aria-hidden="true" />
                        <div className={styles.metaCell}>
                            <span className={styles.metaValue}>{fundingPct}%</span>
                            <span className={styles.metaLabel}>of first batch funded</span>
                        </div>
                        <div className={styles.metaDivider} aria-hidden="true" />
                        <div className={styles.metaCell}>
                            <span className={styles.metaValue}>3</span>
                            <span className={styles.metaLabel}>tiers · 100 founder slots</span>
                        </div>
                    </div>

                    <div
                        className={styles.fundingBar}
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={fundingPct}
                    >
                        <div className={styles.fundingFill} style={{ width: `${fundingPct}%` }} />
                    </div>
                    <p className={styles.fundingCaption}>
                        {FUNDING_NOW} of {FUNDING_GOAL} first-batch reservations claimed
                    </p>
                </div>
            </section>

            {/* MAIN: cart + form */}
            <section className={styles.section}>
                <div className={styles.container}>
                    <div className={styles.mainGrid}>
                        {/* LEFT — product cart / context */}
                        <aside className={styles.cartCard}>
                            {product ? (
                                <>
                                    <div className={styles.cartHead}>
                                        <p className={styles.kicker}>YOUR RESERVATION</p>
                                        <h2 className={styles.cartTitle}>What you are backing</h2>
                                    </div>

                                    {product.images.length > 0 && (
                                        <div className={styles.gallery}>
                                            <div
                                                className={styles.galleryMain}
                                                style={{
                                                    backgroundImage: `url(${product.images[activeImage] || product.images[0]})`,
                                                }}
                                                role="img"
                                                aria-label={`${product.name} image`}
                                            />
                                            {product.images.length > 1 && (
                                                <div className={styles.thumbs}>
                                                    {product.images.map((url, idx) => (
                                                        <button
                                                            key={`${product.sku}-thumb-${idx}`}
                                                            type="button"
                                                            onClick={() => setActiveImage(idx)}
                                                            aria-label={`View image ${idx + 1}`}
                                                            aria-current={idx === activeImage}
                                                            className={`${styles.thumb} ${idx === activeImage ? styles.thumbActive : ''}`}
                                                            style={{ backgroundImage: `url(${url})` }}
                                                        />
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className={styles.cartBody}>
                                        <p className={styles.sku}>{product.sku}</p>
                                        <h3 className={styles.productName}>{product.name}</h3>
                                        {product.longDescription || product.description ? (
                                            <p className={styles.productDesc}>
                                                {product.longDescription || product.description}
                                            </p>
                                        ) : null}

                                        {product.bullets.length > 0 && (
                                            <ul className={styles.cartBullets}>
                                                {product.bullets.slice(0, 4).map((bullet, idx) => (
                                                    <li key={`bullet-${idx}`}>{bullet}</li>
                                                ))}
                                            </ul>
                                        )}

                                        <div className={styles.priceBlock}>
                                            <div className={styles.priceRow}>
                                                <span className={styles.priceLabel}>Public launch price</span>
                                                <span className={styles.priceStrike}>
                                                    {formatPriceDisplay(product.price, product.currency, product.priceLabel)}
                                                </span>
                                            </div>
                                            <div className={styles.priceRow}>
                                                <span className={styles.priceLabelStrong}>
                                                    {tierPricing.tier.label} price
                                                </span>
                                                <span className={styles.priceFinal}>
                                                    {tierPricing.finalPrice !== null
                                                        ? formatPriceDisplay(tierPricing.finalPrice, product.currency)
                                                        : formatPriceDisplay(product.price, product.currency, product.priceLabel)}
                                                </span>
                                            </div>
                                            {tierPricing.savings > 0 && (
                                                <p className={styles.savings}>
                                                    You save{' '}
                                                    <strong>
                                                        {formatPriceDisplay(tierPricing.savings, product.currency)}
                                                    </strong>{' '}
                                                    ({tierPricing.tier.discountPct}% off) — locked for your reservation.
                                                </p>
                                            )}
                                            <p className={styles.priceFootnote}>
                                                No charge today. We email to confirm before collecting payment.
                                            </p>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className={styles.genericCard}>
                                    <p className={styles.kicker}>WHAT YOU GET</p>
                                    <h2 className={styles.cartTitle}>Be first in line</h2>
                                    <p className={styles.productDesc}>
                                        Phasmida is built in the open, batch by batch. Joining the waitlist
                                        puts you ahead of the public launch and unlocks behind-the-scenes
                                        updates straight from the workshop.
                                    </p>
                                    <ul className={styles.genericList}>
                                        <li>
                                            <strong>Real updates.</strong> Production photos, firmware
                                            changelogs, and honest delays — never marketing fluff.
                                        </li>
                                        <li>
                                            <strong>Priority over public launch.</strong> Reserved units ship
                                            before we open public ordering.
                                        </li>
                                        <li>
                                            <strong>Early access pricing.</strong> When you reserve a specific
                                            product, founders pricing is locked to your account.
                                        </li>
                                    </ul>
                                </div>
                            )}
                        </aside>

                            {/* RIGHT — tier picker + form */}
                            <div className={styles.formColumn}>
                                {isProductLanding && (
                                <div className={styles.tierGroup} role="radiogroup" aria-label="Pledge tier">
                                    <p className={styles.kicker}>1 · CHOOSE YOUR TIER</p>
                                    <div className={styles.tierGrid}>
                                        {WAITLIST_TIERS.map((tier) => {
                                            const isSelected = tier.id === selectedTier;
                                            const tierPrice =
                                                product && typeof product.price === 'number'
                                                    ? computeTierPrice(product.price, tier.id)
                                                    : null;

                                            return (
                                                <button
                                                    key={tier.id}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={isSelected}
                                                    onClick={() => setSelectedTier(tier.id)}
                                                    className={`${styles.tierCard} ${styles[`tier_${tier.accent}`]} ${isSelected ? styles.tierSelected : ''}`}
                                                >
                                                    <span className={styles.tierEyebrow}>{tier.eyebrow}</span>
                                                    <span className={styles.tierLabel}>{tier.label}</span>
                                                    {tierPrice && tierPrice.finalPrice !== null ? (
                                                        <span className={styles.tierPrice}>
                                                            {formatPriceDisplay(tierPrice.finalPrice, product.currency)}
                                                            {tier.discountPct > 0 && (
                                                                <span className={styles.tierStrike}>
                                                                    {formatPriceDisplay(product.price, product.currency)}
                                                                </span>
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <span className={styles.tierPrice}>
                                                            {tier.discountPct > 0 ? `${tier.discountPct}% off` : 'No payment'}
                                                        </span>
                                                    )}
                                                    <ul className={styles.tierPerks}>
                                                        {tier.perks.map((perk, idx) => (
                                                            <li key={`${tier.id}-perk-${idx}`}>{perk}</li>
                                                        ))}
                                                    </ul>
                                                    <span className={styles.tierIndicator} aria-hidden="true">
                                                        {isSelected ? 'Selected' : 'Choose'}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className={styles.formCard}>
                                {status === 'success' ? (
                                    <div className={styles.successWrap}>
                                        <p className={styles.kicker}>YOU ARE IN</p>
                                        <h3 className={styles.successTitle}>
                                            Welcome aboard, {formData.fullName.split(' ')[0] || 'founder'}.
                                        </h3>
                                        <p className={styles.successCopy}>
                                            You reserved <strong>{resolvedInterestLabel}</strong> on the{' '}
                                            <strong>{getTier(selectedTier).label}</strong> tier.
                                        </p>
                                        <div className={styles.successQueue}>
                                            <span className={styles.successQueueLabel}>Your queue position</span>
                                            <span className={styles.successQueueNum}>
                                                #{result?.queuePosition || '-'}
                                            </span>
                                        </div>
                                        <p className={styles.bodyMuted}>
                                            Confirmation sent to <strong>{formData.email}</strong>. We will be in
                                            touch the moment your tier ships.
                                        </p>
                                        <div className={styles.successActions}>
                                            {!isProductLanding ? (
                                                <Button variant="ghostDark" size="md" onClick={handleJoinAnother}>
                                                    Reserve another
                                                </Button>
                                            ) : (
                                                <Button variant="ghostDark" size="md" href="/shop">
                                                    Back to shop
                                                </Button>
                                            )}
                                            <Button variant="primary" size="md" href="/smartcloud">
                                                Explore Smart Cloud
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <form className={styles.form} onSubmit={handleSubmit}>
                                        <div className={styles.formHeader}>
                                            <p className={styles.kicker}>
                                                {isProductLanding ? '2 · YOUR DETAILS' : 'YOUR DETAILS'}
                                            </p>
                                            <h3 className={styles.formTitle}>
                                                {isProductLanding ? 'Lock in your reservation' : 'Join the waitlist'}
                                            </h3>
                                        </div>

                                        {!isProductLanding && (
                                            <label className={styles.field}>
                                                <span>Interest</span>
                                                <select
                                                    value={formData.interestKey}
                                                    onChange={(event) => handleInterestChange(event.target.value)}
                                                    required
                                                >
                                                    {DEFAULT_INTERESTS.map((item) => (
                                                        <option key={item.key} value={item.key}>
                                                            {item.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}

                                        <div className={styles.fieldRow}>
                                            <label className={styles.field}>
                                                <span>Full name</span>
                                                <input
                                                    type="text"
                                                    value={formData.fullName}
                                                    onChange={(event) =>
                                                        setFormData((prev) => ({ ...prev, fullName: event.target.value }))
                                                    }
                                                    placeholder="Your full name"
                                                    minLength={2}
                                                    required
                                                />
                                            </label>
                                            <label className={styles.field}>
                                                <span>Country</span>
                                                <input
                                                    type="text"
                                                    value={formData.country}
                                                    onChange={(event) =>
                                                        setFormData((prev) => ({ ...prev, country: event.target.value }))
                                                    }
                                                    placeholder="Croatia"
                                                    minLength={2}
                                                    required
                                                />
                                            </label>
                                        </div>

                                        <label className={styles.field}>
                                            <span>Email</span>
                                            <input
                                                type="email"
                                                value={formData.email}
                                                onChange={(event) =>
                                                    setFormData((prev) => ({ ...prev, email: event.target.value }))
                                                }
                                                placeholder="you@example.com"
                                                required
                                            />
                                        </label>

                                        <label className={styles.checkboxField}>
                                            <input
                                                type="checkbox"
                                                checked={formData.consent}
                                                onChange={(event) =>
                                                    setFormData((prev) => ({ ...prev, consent: event.target.checked }))
                                                }
                                                required
                                            />
                                            <span>
                                                I agree to receive waitlist updates and confirm my reservation by email.
                                            </span>
                                        </label>

                                        <Button
                                            type="submit"
                                            variant="primary"
                                            size="lg"
                                            fullWidth
                                            disabled={status === 'submitting'}
                                        >
                                            {status === 'submitting'
                                                ? 'Reserving...'
                                                : isProductLanding
                                                    ? `Reserve · ${getTier(selectedTier).label}`
                                                    : 'Join waitlist'}
                                        </Button>

                                        <p className={styles.formFootnote}>
                                            No payment today. Cancel any time before production opens.
                                        </p>

                                        {status === 'error' && <p className={styles.error}>{errorMessage}</p>}
                                    </form>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* WHY PLEDGE */}
            <section className={styles.whySection}>
                <div className={styles.container}>
                    <p className={styles.kickerCenter}>WHY BACK PHASMIDA</p>
                    <h2 className={styles.sectionTitle}>Bootstrapped, built in the open.</h2>
                    <p className={styles.sectionLead}>
                        We are not a venture-funded launch. Every reservation directly funds the next
                        batch — tooling, certification, components, and the people building it.
                    </p>

                    <div className={styles.whyGrid}>
                        <article className={styles.whyCard}>
                            <span className={styles.whyNum}>01</span>
                            <h3 className={styles.whyTitle}>Real impact</h3>
                            <p className={styles.whyBody}>
                                Your reservation is a vote and a budget line. We publish what each batch
                                funded and ship the next one when it is ready.
                            </p>
                        </article>
                        <article className={styles.whyCard}>
                            <span className={styles.whyNum}>02</span>
                            <h3 className={styles.whyTitle}>Founders pricing</h3>
                            <p className={styles.whyBody}>
                                Tier pricing is locked for your confirmed reservation and first shipment
                                window, with no surprise repricing before payment confirmation.
                            </p>
                        </article>
                        <article className={styles.whyCard}>
                            <span className={styles.whyNum}>03</span>
                            <h3 className={styles.whyTitle}>Risk-free</h3>
                            <p className={styles.whyBody}>
                                Nothing is charged until your batch is in production and you have confirmed
                                shipping. If we cannot deliver, you are not on the hook.
                            </p>
                        </article>
                    </div>
                </div>
            </section>

            {/* FAQ */}
            <section className={styles.faqSection}>
                <div className={styles.container}>
                    <p className={styles.kickerCenter}>FAQ</p>
                    <h2 className={styles.sectionTitle}>Straight answers.</h2>
                    <div className={styles.faqList}>
                        {FAQ_ITEMS.map((item, idx) => (
                            <details key={`faq-${idx}`} className={styles.faqItem}>
                                <summary className={styles.faqQuestion}>{item.q}</summary>
                                <p className={styles.faqAnswer}>{item.a}</p>
                            </details>
                        ))}
                    </div>
                </div>
            </section>
        </main>
    );
}
