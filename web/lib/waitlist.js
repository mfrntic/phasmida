function getInterestType(interestKey) {
  if (typeof interestKey !== 'string') {
    return 'topic';
  }

  if (interestKey.startsWith('product:')) {
    return 'product';
  }

  return 'topic';
}

function normalizeInterestKey(value, fallback = 'topic:general') {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return fallback;
  }

  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9:-]/g, '');

  if (normalized.length < 3) {
    return fallback;
  }

  return normalized;
}

function buildWaitlistHref({
  interestKey,
  interestLabel,
  productRef,
  source,
} = {}) {
  const query = new URLSearchParams();

  if (interestKey) {
    query.set('interest', interestKey);
  }

  if (interestLabel) {
    query.set('label', interestLabel);
  }

  if (productRef) {
    query.set('product', productRef);
  }

  if (source) {
    query.set('source', source);
  }

  const queryString = query.toString();
  if (!queryString) {
    return '/waitlist';
  }

  return `/waitlist?${queryString}`;
}

const WAITLIST_TIERS = [
  {
    id: 'founder',
    label: 'Founder Edition',
    eyebrow: 'LIMITED · FIRST FACTORY BATCH',
    discountPct: 15,
    perks: [
      'Founder Edition packaging + numbered serial',
      'Bundled API key pre-provisioned by Phasmida (one key per device)',
      'Printed pairing code for fast device claim in Smart Cloud',
      'Priority support during first-batch rollout',
    ],
    accent: 'gold',
  },
  {
    id: 'early-bird',
    label: 'Early Bird',
    eyebrow: 'EARLY ACCESS · BATCH PRIORITY',
    discountPct: 10,
    perks: [
      'Ship in the first production batch',
      'Bundled API key pre-provisioned by Phasmida (one key per device)',
      'Printed pairing code for quick onboarding and claim flow',
      'Early access to firmware and app updates from the same product line',
    ],
    accent: 'forest',
  },
  {
    id: 'standard',
    label: 'Reserve a spot',
    eyebrow: 'NO PAYMENT · NOTIFY ME',
    discountPct: 0,
    perks: [
      'Priority over public launch buyers',
      'Get notified the moment we open shipping',
      'Cancel any time, zero commitment',
    ],
    accent: 'stone',
  },
];

function getTier(tierId) {
  return WAITLIST_TIERS.find((tier) => tier.id === tierId) || WAITLIST_TIERS[2];
}

function computeTierPrice(basePrice, tierId) {
  const tier = getTier(tierId);
  if (typeof basePrice !== 'number' || Number.isNaN(basePrice)) {
    return { tier, finalPrice: null, savings: 0 };
  }

  const finalPrice = basePrice * (1 - tier.discountPct / 100);
  const savings = basePrice - finalPrice;

  return {
    tier,
    finalPrice: Math.round(finalPrice * 100) / 100,
    savings: Math.round(savings * 100) / 100,
  };
}

function formatCurrency(value, currency = 'EUR', locale = 'en') {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return null;
  }

  try {
    return new Intl.NumberFormat(locale === 'hr' ? 'hr-HR' : 'en-IE', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export {
  buildWaitlistHref,
  getInterestType,
  normalizeInterestKey,
  WAITLIST_TIERS,
  getTier,
  computeTierPrice,
  formatCurrency,
};
