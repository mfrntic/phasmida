/**
 * Seed script to populate MongoDB with test data
 * Run: node --env-file=.env scripts/seed.js
 *
 * Products:
 *   Smart Components — Class A/B bundles (waitlist, pre-release)
 *     PHA-NODE-CLIMATE-001     Phasmida Climate Node        (P1, from 129–149 EUR)
 *     PHA-NODE-CLIMATE-PRO-001 Phasmida Climate Pro Node    (P2, from 149–179 EUR)
 *     PHA-NODE-VISION-001      Phasmida Vision Node         (P3, from 119–159 EUR)
 *   Smart Components — Class C accessories (direct sale)
 *     PHA-ACC-HUB-001          Grove Port Splitter 1→3      11 EUR
 *     PHA-ACC-DLIGHT-001       Ambient Light Sensor         14 EUR
 *     PHA-ACC-EARTH-001        Soil Moisture Sensor         11 EUR
 *     PHA-ACC-RGBLED-001       RGB LED Module               11 EUR
 *     PHA-ACC-CABLE100-001     Grove Cable 100 cm           11 EUR
 *     PHA-ACC-CABLE50-001      Grove Cable 50 cm (2-pack)   11 EUR
 *   Bio Shop
 *     BIO-SHOP-SUBSTRATE-001   Premium Bio Substrate Mix    29.99 EUR
 *     BIO-SHOP-SPRINGTAILS-001 White Springtails Culture    14.99 EUR
 *     BIO-SHOP-ISOPODS-001     Dwarf White Isopods          19.99 EUR
 *     BIO-SHOP-OAKLEAF-001     Dried Oak Leaves 500 g        9.99 EUR
 *     BIO-SHOP-KIT-001         Phasmida Starter Kit        199.99 EUR
 */

const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGO_DB;

if (!MONGO_URI || !DB_NAME) {
  console.error('[Seed] Missing required env vars: MONGODB_URI, MONGO_DB');
  process.exit(1);
}

async function seedDatabase() {
  const client = new MongoClient(MONGO_URI);

  try {
    await client.connect();
    console.log('[Seed] Connected to MongoDB');

    const db = client.db(DB_NAME);

    // Clear existing collections
    await db.collection('blog_categories').deleteMany({});
    await db.collection('blog_posts').deleteMany({});
    await db.collection('products').deleteMany({});
    await db.collection('waitlist_entries').deleteMany({});
    await db.collection('contact_submissions').deleteMany({});
    await db.collection('newsletter_subscriptions').deleteMany({});
    await db.collection('byoh_leads').deleteMany({});
    console.log('[Seed] Cleared existing collections');

    // ──────────────────────────────────────────────────────────
    // BLOG CATEGORIES
    // ──────────────────────────────────────────────────────────
    const categories = await db.collection('blog_categories').insertMany([
      { name: 'Knowledge', slug: 'knowledge', description: 'General knowledge and tips' },
      { name: 'Species', slug: 'species', description: 'Information about different species' },
      { name: 'Materials', slug: 'materials', description: 'Materials and supplies' },
      { name: 'Substrate & Soil', slug: 'substrate-soil', description: 'Substrate and soil guides' },
      { name: 'Sterilization Methods', slug: 'sterilization-methods', description: 'Sterilization techniques' },
      { name: 'Field Notes', slug: 'field-notes', description: 'Field observations and notes' },
      { name: 'Smart Cloud Insights', slug: 'smart-cloud-insights', description: 'Smart Cloud platform insights' },
    ]);
    console.log(`[Seed] Inserted ${categories.insertedCount} blog categories`);

    // ──────────────────────────────────────────────────────────
    // BLOG POSTS
    // ──────────────────────────────────────────────────────────
    const blogPosts = await db.collection('blog_posts').insertMany([
      {
        title: 'Getting Started with Terrarium Cultivation',
        slug: 'getting-started-cultivation',
        category: 'knowledge',
        excerpt: 'Learn the fundamentals of terrarium cultivation: microclimate management, substrate layers, and the biology behind a thriving enclosure.',
        body: 'Creating a healthy terrarium begins well before you introduce any animals. Understanding your target microclimate — temperature range, humidity band, and airflow — is the foundation of every successful setup. This guide walks through the key decisions: selecting a housing format, layering your substrate, sourcing clean biological cultures, and calibrating your monitoring hardware before the first inhabitant arrives.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-20'),
        published: true,
        image: '/assets/images/blog-1.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Phasmatodea: A Practical Species Guide',
        slug: 'phasmatodea-species-guide',
        category: 'species',
        excerpt: 'A concise guide to the most commonly kept stick insects and leaf insects, with care notes and habitat requirements for each genus.',
        body: 'The order Phasmatodea is among the most morphologically diverse in the insect world. From the robust Eurycantha calcarata to the slender Sipyloidea sipylus, each genus presents unique husbandry requirements. This guide summarises humidity tolerances, temperature preferences, substrate needs, and social behaviour for twelve of the most frequently kept species in European collections.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-15'),
        published: true,
        image: '/assets/images/blog-2.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Optimal Substrate Preparation',
        slug: 'optimal-substrate-preparation',
        category: 'substrate-soil',
        excerpt: 'How to prepare and sterilise substrate for maximum biological stability and consistent moisture behaviour.',
        body: 'Substrate is the foundation layer of any bioactive enclosure. A well-prepared mix retains the right amount of moisture, supports drainage, and maintains beneficial microfauna populations. This article covers coconut coir blending ratios, sterilisation methods to eliminate contaminants without destroying structure, and field-testing substrate readiness before adding live cultures.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-10'),
        published: true,
        image: '/assets/images/blog-3.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Why Generic Sensors Are Not Enough',
        slug: 'why-generic-sensors-fail-terrariums',
        category: 'smart-cloud-insights',
        excerpt: 'Off-the-shelf temperature and humidity sensors were designed for home climate control — not enclosed biological habitats. Here is what gets lost in translation.',
        body: 'When you place a standard DHT22 inside a terrarium, it gives you a number. What it cannot give you is context: is the reading from the warm basking zone or the cool humid corner? Is the humidity measurement affected by condensation on the sensor housing? This article examines three failure modes of generic sensing in enclosed environments and explains how dedicated, calibrated hardware changes the picture.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-05'),
        published: true,
        image: '/assets/images/blog-4.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Isopods and Springtails: The Clean-Up Crew Explained',
        slug: 'isopods-springtails-cleanup-crew',
        category: 'knowledge',
        excerpt: 'Understand the biology and roles of Dwarf White isopods and tropical springtails in bioactive terrarium systems.',
        body: 'A bioactive terrarium is not just an enclosure with live plants — it is a functioning micro-ecosystem. Dwarf White isopods (Trichorhina tomentosa) and tropical springtails (Folsomia candida) form the detritivore layer, processing waste organics before they can generate harmful pathogens. This guide explains how to establish, sustain, and scale these cultures, and how Smart Cloud monitoring can help you track enclosure health over time.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-03-28'),
        published: true,
        image: '/assets/images/blog-5.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        title: 'Smart Cloud in a Controlled Growing Environment',
        slug: 'smart-cloud-controlled-growing',
        category: 'smart-cloud-insights',
        excerpt: 'Smart Cloud was built for terraristics — but the sensor platform works equally well for indoor herb gardens, mushroom grows, and small-scale commercial cultivation.',
        body: 'The underlying technology of Smart Cloud does not care whether you are monitoring a glass terrarium or a grow tent. What matters is the precision of the measurement and the reliability of the alert. This field note documents how an indoor grower used two Climate Nodes to track temperature and humidity gradients across a 4-shelf vertical grow rack, and what the data revealed about airflow distribution they had not noticed before.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-03-20'),
        published: true,
        image: '/assets/images/blog-6.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${blogPosts.insertedCount} blog posts`);

    // Create text index on blog_posts for search functionality
    await db.collection('blog_posts').createIndex({ title: 'text', excerpt: 'text', body: 'text' });
    console.log('[Seed] Created text index on blog_posts');

    // ──────────────────────────────────────────────────────────
    // PRODUCTS — Smart Components, Class A/B: pre-release bundles (waitlist)
    // Hardware: M5Stack CoreS3 SE (ESP32-S3, Wi-Fi, 2" touch display)
    //           + M5GO Battery Bottom3 (500 mAh rechargeable)
    //           + sensor module — pre-flashed with Phasmida firmware
    // Pricing guardrail: hard floor 99 EUR, no public discount below that
    // ──────────────────────────────────────────────────────────
    const smartBundles = [
      {
        name: 'Phasmida Climate Node',
        sku: 'PHA-NODE-CLIMATE-001',
        category: 'smart-components',
        // Price in EUR (indicative pre-release, P1 tier: 129–149 EUR)
        price: 139,
        currency: 'EUR',
        description: 'A complete climate monitoring node with real-time temperature, humidity, and atmospheric pressure sensing. Ships with Phasmida firmware pre-installed and activates automatically with Smart Cloud on first power-up.',
        longDescription: 'The Climate Node combines the CoreS3 SE processing unit, rechargeable battery base, and a high-precision ENV III sensor (SHT30 + QMP6988) into a single ready-to-deploy device. Accuracy: ±0.2 °C / ±2% RH / ±3.9 Pa. Wi-Fi connected, sub-minute data latency, threshold alerts included. No configuration required — pair with Smart Cloud in seconds.',
        image: '/assets/images/product-sensor-env3.jpg',
        available: false,
        smartComponent: true,
        waitlistOnly: true,
        pricingTier: 'P1',
        pricingMessage: 'Starting from 129–149 EUR',
        priceFloor: 99,
        sensors: ['temperature', 'humidity', 'pressure'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Phasmida Climate Pro Node',
        sku: 'PHA-NODE-CLIMATE-PRO-001',
        category: 'smart-components',
        // P2 tier: 149–179 EUR
        price: 159,
        currency: 'EUR',
        description: 'An advanced climate monitoring node with temperature, humidity, atmospheric pressure, and air quality (VOC/gas index) sensing. Pre-flashed with Phasmida firmware. Designed for enclosures where air quality and gas trace detection matters.',
        longDescription: 'The Climate Pro Node uses the ENV Pro sensor (BME688), adding a volatile organic compound (VOC) and gas index measurement to the full climate dataset. Ideal for densely planted enclosures, mushroom grows, or cultivation environments where off-gassing matters. Accuracy: ±0.5 °C / ±3% RH / ±0.12 hPa. Same compact form factor and Zero-Touch activation as the Climate Node.',
        image: '/assets/images/product-sensor-pro.webp',
        available: false,
        smartComponent: true,
        waitlistOnly: true,
        pricingTier: 'P2',
        pricingMessage: 'Starting from 149–179 EUR',
        priceFloor: 99,
        sensors: ['temperature', 'humidity', 'pressure', 'air-quality'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Phasmida Vision Node',
        sku: 'PHA-NODE-VISION-001',
        category: 'smart-components',
        // P3 tier: 119–159 EUR
        price: 129,
        currency: 'EUR',
        description: 'A live camera monitoring node for visual observation of your enclosure from anywhere. Wide-angle fisheye lens, automatic Smart Cloud stream activation, and motion detection alerting.',
        longDescription: 'The Vision Node pairs the CoreS3 SE with a wide-angle fisheye camera module (OV3660, 2MP) and rechargeable battery base. Stream live video, capture scheduled snapshots, and receive motion-triggered alerts through Smart Cloud. Ideal for nocturnal species monitoring or tracking activity patterns over time. Activates automatically on first power-up — no network configuration required.',
        image: '/assets/images/product-live-camera.jpg',
        available: false,
        smartComponent: true,
        waitlistOnly: true,
        pricingTier: 'P3',
        pricingMessage: 'Starting from 119–159 EUR',
        priceFloor: 99,
        sensors: ['camera', 'motion-detection'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // ──────────────────────────────────────────────────────────
    // PRODUCTS — Smart Components, Class C: accessories (direct sale)
    // Pricing guardrail: min 100% markup on landed cost
    // ──────────────────────────────────────────────────────────
    const smartAccessories = [
      {
        name: 'Grove Port Splitter 1→3',
        sku: 'PHA-ACC-HUB-001',
        category: 'smart-components',
        price: 11,
        currency: 'EUR',
        description: 'Expand a single Grove port on your Phasmida node into three independent connections. Enables simultaneous attachment of multiple sensors without additional hardware.',
        image: '/assets/images/product-smart-controller.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Ambient Light Sensor',
        sku: 'PHA-ACC-DLIGHT-001',
        category: 'smart-components',
        price: 14,
        currency: 'EUR',
        description: 'Digital illuminance sensor (BH1750FVI) with a 1–65,535 lx detection range. Grove-compatible, I2C interface. Add photoperiod tracking or light-cycle logging to any Phasmida Climate Node.',
        image: '/assets/images/product-sensor-dlight.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        sensors: ['light'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Soil Moisture Sensor',
        sku: 'PHA-ACC-EARTH-001',
        category: 'smart-components',
        price: 11,
        currency: 'EUR',
        description: 'Resistive substrate moisture sensor for real-time soil wetness feedback. Compatible with all Phasmida Climate Nodes via Grove connector. Useful for planted enclosures and cultivation setups.',
        image: '/assets/images/product-1.jpg',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        sensors: ['soil-moisture'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'RGB LED Module',
        sku: 'PHA-ACC-RGBLED-001',
        category: 'smart-components',
        price: 11,
        currency: 'EUR',
        description: 'Programmable SK6812 RGB LED unit. Use for photoperiod simulation, visual alert signalling, or ambient accent lighting in your enclosure. Grove-compatible.',
        image: '/assets/images/product-2.jpg',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Grove Cable 100 cm',
        sku: 'PHA-ACC-CABLE100-001',
        category: 'smart-components',
        price: 11,
        currency: 'EUR',
        description: 'Unbuckled HY2.0-4P Grove cable, 100 cm. Extend sensor reach across larger enclosures or unconventional mounting configurations.',
        image: '/assets/images/product-3.jpg',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Grove Cable 50 cm (2-pack)',
        sku: 'PHA-ACC-CABLE50-001',
        category: 'smart-components',
        price: 11,
        currency: 'EUR',
        description: 'Two unbuckled HY2.0-4P Grove cables, 50 cm each. Compact routing for sensors in standard terrarium or grow-tent configurations.',
        image: '/assets/images/product-4.jpg',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    // ──────────────────────────────────────────────────────────
    // PRODUCTS — Bio Shop
    // ──────────────────────────────────────────────────────────
    const bioShopProducts = [
      {
        name: 'Premium Bio Substrate Mix',
        sku: 'BIO-SHOP-SUBSTRATE-001',
        category: 'bio-shop',
        price: 29.99,
        currency: 'EUR',
        description: '100% natural coconut coir substrate blend with perlite and horticultural charcoal. Formulated for optimal moisture retention, drainage, and long-term biological stability in tropical and subtropical enclosures.',
        image: '/assets/images/bio-substrate.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'White Springtails Culture (50 ml)',
        sku: 'BIO-SHOP-SPRINGTAILS-001',
        category: 'bio-shop',
        price: 14.99,
        currency: 'EUR',
        description: 'Established tropical springtail culture (Folsomia candida). A clean-up crew essential for bioactive setups — processes waste organics and prevents mould before it establishes. Ships live in a 50 ml container with medium.',
        image: '/assets/images/bio-springtails.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Dwarf White Isopods (25+ individuals)',
        sku: 'BIO-SHOP-ISOPODS-001',
        category: 'bio-shop',
        price: 19.99,
        currency: 'EUR',
        description: 'Trichorhina tomentosa — the standard detritivore for bioactive terrariums. Small size, high reproductive rate, and suitable for humid and semi-arid enclosures alike. Ships as a starter colony of 25+ individuals.',
        image: '/assets/images/bio-isopods-dwarf-white.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Dried Oak Leaves (500 g)',
        sku: 'BIO-SHOP-OAKLEAF-001',
        category: 'bio-shop',
        price: 9.99,
        currency: 'EUR',
        description: 'Dried and cleaned oak leaf litter. Used as surface cover, humid microhabitat, and a natural food source for isopods and springtails. Sustainably collected, pesticide-free. 500 g bulk pack.',
        image: '/assets/images/bio-oak-leaf.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        name: 'Phasmida Starter Kit',
        sku: 'BIO-SHOP-KIT-001',
        category: 'bio-shop',
        price: 199.99,
        currency: 'EUR',
        description: 'Complete starter setup for a first bioactive terrarium. Includes Premium Bio Substrate Mix (3 L), White Springtails Culture, Dwarf White Isopods, and a curated selection of Oak Leaves and Cork Bark. Everything you need to establish a stable living enclosure.',
        image: '/assets/images/bio-substrate.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const allProducts = [...smartBundles, ...smartAccessories, ...bioShopProducts];
    const productsResult = await db.collection('products').insertMany(allProducts);
    console.log(
      `[Seed] Inserted ${productsResult.insertedCount} products` +
      ` (${smartBundles.length} smart bundles, ${smartAccessories.length} accessories, ${bioShopProducts.length} bio-shop)`
    );

    console.log('[Seed] Database seeding completed successfully!');
  } catch (error) {
    console.error('[Seed] Error:', error.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

seedDatabase();
