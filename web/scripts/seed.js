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

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://phasmida:K9pL2%21nZ8%24vM1qR@mongodb.monachus-informatika.hr:27017/?tls=true&authSource=phasmida';
const DB_NAME = process.env.MONGO_DB || 'phasmida';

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
    await db.collection('smartcloud_content').deleteMany({});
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
        locale: 'en',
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
        locale: 'en',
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
        locale: 'en',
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
        locale: 'en',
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
        locale: 'en',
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
        locale: 'en',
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
      {
        locale: 'en',
        title: 'Temperature — Live and Trended',
        slug: 'temperature-live-and-trended',
        category: 'smart-cloud-insights',
        excerpt: 'How Smart Cloud captures, logs, and visualizes temperature data with 24-hour trends and device-level accuracy.',
        body: 'Temperature is the single most critical variable in any terrarium or controlled environment. Smart Cloud measures air temperature continuously through calibrated sensors, logs every reading with a 5-minute resolution, and displays both current values and 24-hour min/max data with a trend graph. This real-time visibility lets you catch thermal drift before it impacts your animals or plants. Set alert thresholds per device and receive an email notification the moment temperature leaves your target range.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-25'),
        published: true,
        image: '/assets/images/env-pro-unit.webp',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Humidity — Always in Range',
        slug: 'humidity-always-in-range',
        category: 'smart-cloud-insights',
        excerpt: 'Relative humidity monitoring with automated alerts keeps your bioactive enclosures in the optimal zone.',
        body: 'Humidity is often the first variable to slip out of control in an unmonitored terrarium. Smart Cloud tracks relative humidity in real time and lets you set a target range per enclosure. The moment humidity drifts above or below your configured window, you receive an alert — giving you time to adjust ventilation, misting frequency, or substrate moisture before your animals experience stress. Every device shows current humidity, today\'s min/max, and a 24-hour trend curve.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-24'),
        published: true,
        image: '/assets/images/pillar-insights.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Live Camera Stream',
        slug: 'live-camera-stream',
        category: 'smart-cloud-insights',
        excerpt: 'Monitor your enclosure visually from anywhere with a live MJPEG stream embedded in your dashboard.',
        body: 'Sometimes numbers alone do not tell the whole story. Is your animal actually eating? Did that molt complete successfully? Smart Cloud supports an optional camera module that streams live video directly to your dashboard — visible only to you. The feed is MJPEG (standard web video), works on any browser, and requires zero additional configuration. Check on a clutch hatching, a feeding, or a creature in distress without ever leaving your desk or phone.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-23'),
        published: true,
        image: '/assets/images/cam-wide.webp',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Multi-Device Overview',
        slug: 'multi-device-overview',
        category: 'smart-cloud-insights',
        excerpt: 'Manage multiple enclosures from one dashboard with status at a glance for every paired module.',
        body: 'Serious keepers maintain more than one terrarium. Smart Cloud is built for collections, not just single setups. One dashboard page lists every paired module with its current status: online, last reading timestamp, and active alerts. Drill into any device for detailed trend analysis, alert history, and configuration options. Perfect for breeding programs, rescue operations, or hobby collections that have grown beyond a single enclosure.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-22'),
        published: true,
        image: '/assets/images/usecase-advanced.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${blogPosts.insertedCount} blog posts`);

    // Create text index on blog_posts for search functionality
    await db.collection('blog_posts').createIndex({ title: 'text', excerpt: 'text', body: 'text' });
    console.log('[Seed] Created text index on blog_posts');

    // ──────────────────────────────────────────────────────────
    // PRODUCTS — Smart Components
    // ──────────────────────────────────────────────────────────
    const smartComponents = [
      // 1. BUNDLES
      {
        locale: 'en',
        name: 'Phasmida Basic Bundle',
        sku: 'PHA-BUN-BASIC-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'bundle',
        productSubgroup: 'climate-node',
        sortOrder: 10,
        price: 139,
        currency: 'EUR',
        priceLabel: '139 €',
        description: 'Complete climate node with touchscreen controller, battery base, and ENV III sensing for precise temperature, humidity, and pressure telemetry. Built for reliable 24/7 terrarium monitoring with fast wireless sync to Smart Cloud.',
        longDescription: 'The Basic Bundle pairs a dual-core ESP32-S3 controller (240 MHz, 16 MB Flash, 8 MB PSRAM) with a rechargeable 500 mAh battery base and an ENV III sensor stack (SHT30 + QMP6988). You get stable environmental readings, responsive local UI control, and continuous cloud reporting suitable for both daily husbandry and long-term trend analysis. The module supports low-power operation, threshold-based notifications, and rapid onboarding through device pairing and guided Wi-Fi setup.',
        bullets: [
          'Dual-core ESP32-S3 controller at 240 MHz for stable edge processing and cloud sync.',
          '16 MB Flash and 8 MB PSRAM for buffering, secure transport, and responsive UI workflows.',
          '2.0-inch touchscreen interface for local setup and immediate status checks at enclosure side.',
          'Rechargeable 500 mAh battery base for autonomous operation and cleaner cable routing.',
          'ENV III stack combines SHT30 (temperature/humidity) with QMP6988 (pressure) for high-precision climate telemetry.',
          'Designed for continuous Smart Cloud reporting with alert thresholds and fast pairing activation.',
        ],
        specs: [
          { label: 'Controller', value: 'ESP32-S3 dual-core Xtensa LX7, 240 MHz' },
          { label: 'Memory', value: '16 MB Flash + 8 MB PSRAM' },
          { label: 'Wireless', value: 'Wi-Fi 2.4 GHz (802.11 b/g/n)' },
          { label: 'Display', value: '2.0-inch IPS touch display, 320 x 240' },
          { label: 'Battery Base', value: '3.7 V, 500 mAh rechargeable' },
          { label: 'Sensor Stack', value: 'ENV III: SHT30 + QMP6988' },
          { label: 'Dimensions', value: 'Controller 54.0 x 54.0 x 15.5 mm' },
        ],
        image: '/assets/images/core-basic.jpg',
        available: false,
        smartComponent: true,
        waitlistOnly: true,
        sensors: ['temperature', 'humidity', 'pressure'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Pro Bundle',
        sku: 'PHA-BUN-PRO-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'bundle',
        productSubgroup: 'climate-pro-node',
        sortOrder: 20,
        price: 159,
        currency: 'EUR',
        priceLabel: '159 €',
        description: 'Advanced climate and air-quality node with VOC-aware sensing, designed for enclosures where gas build-up, humidity drift, and pressure changes must be tracked together in one dataset.',
        longDescription: 'The Pro Bundle combines the same high-performance controller platform (dual-core ESP32-S3, 16 MB Flash, 8 MB PSRAM) with an ENV Pro sensor based on BME688-class measurements for temperature, humidity, pressure, and gas resistance trends. This enables deeper air-quality insight, including VOC-related index behavior in bioactive or densely planted systems. It is ideal when you need more than raw climate values: you get richer diagnostics, cleaner alert logic, and better decision support for ventilation, misting, and enclosure stability over time.',
        bullets: [
          'Adds VOC-aware gas resistance monitoring on top of full temperature, humidity, and pressure telemetry.',
          'Built for enclosures where off-gassing, airflow quality, and microclimate drift must be correlated.',
          'Supports richer alert logic and cleaner diagnostics than basic climate-only deployments.',
          'Maintains the same high-performance controller architecture used across core bundles.',
          'Suitable for bioactive systems, breeding racks, and high-density planted habitats.',
        ],
        specs: [
          { label: 'Controller', value: 'ESP32-S3 dual-core, 240 MHz' },
          { label: 'Memory', value: '16 MB Flash + 8 MB PSRAM' },
          { label: 'Sensor Core', value: 'ENV Pro (BME688-class) climate + gas resistance' },
          { label: 'Gas Features', value: 'VOC trend support and air-quality index workflows' },
          { label: 'Battery Base', value: '3.7 V, 500 mAh rechargeable' },
          { label: 'Dimensions', value: 'Controller 54.0 x 54.0 x 15.5 mm' },
        ],
        image: '/assets/images/core-pro.jpg',
        available: false,
        smartComponent: true,
        waitlistOnly: true,
        sensors: ['temperature', 'humidity', 'pressure', 'air-quality', 'gas-index'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Vision Module',
        sku: 'PHA-NODE-VISION-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'accessory',
        productSubgroup: 'vision-node',
        sortOrder: 30,
        price: 129,
        currency: 'EUR',
        priceLabel: '129 €',
        description: 'Remote visual monitoring node with wide-angle fisheye optics, scheduled capture support, and motion-aware alerting for continuous enclosure supervision from any browser.',
        longDescription: 'The Vision Module is built around a 3 MP camera path with 120-degree fisheye coverage and an onboard low-power timing workflow for efficient capture cycles. It supports live stream viewing, periodic snapshots, and event-driven notifications so you can monitor molts, feeding activity, and habitat behavior without opening the enclosure. Combined with the rechargeable base and wireless connectivity, it delivers long autonomous runtime and dependable visibility for single enclosures or multi-rack setups.',
        bullets: [
          '3 MP visual pipeline with wide 120-degree fisheye field of view for enclosure-wide coverage.',
          'Supports live stream checks, periodic snapshots, and motion-aware notifications.',
          'Optimized low-power capture cycles reduce battery drain during unattended monitoring.',
          'Useful for molt tracking, feeding checks, hatch monitoring, and behavior observation.',
          'Designed for single enclosures and multi-shelf breeding or grow configurations.',
        ],
        specs: [
          { label: 'Camera', value: 'OV3660-class CMOS, up to 3 MP' },
          { label: 'Lens', value: 'Fisheye optics, 120-degree field of view' },
          { label: 'Controller', value: 'ESP32-class edge module with wireless upload' },
          { label: 'Memory', value: '8 MB PSRAM + 4 MB Flash (camera module class)' },
          { label: 'Power Profile', value: 'Low-power timed capture workflow' },
          { label: 'Module Size', value: '48.0 x 24.0 x 23.3 mm (camera unit class)' },
        ],
        image: '/assets/images/cam-wide.webp',
        available: false,
        smartComponent: true,
        waitlistOnly: true,
        sensors: ['camera', 'motion-detection'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      
      // 2. INDIVIDUAL SENSORS AND ACCESSORIES
      {
        locale: 'en',
        name: 'Phasmida ENV III Sensor',
        sku: 'PHA-SEN-ENV3-01',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'sensor',
        productSubgroup: 'env-iii',
        sortOrder: 40,
        price: 19,
        currency: 'EUR',
        priceLabel: '19 €',
        description: 'High-precision sensor for temperature, humidity, and atmospheric pressure sensing in Smart Cloud setups.',
        compatibleSkus: ['PHA-BUN-BASIC-001', 'PHA-BUN-PRO-001'],
        requiresCoreUnit: true,
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        sensors: ['temperature', 'humidity', 'pressure'],
        image: '/assets/images/product-sensor-env3.webp',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida ENV Pro Sensor',
        sku: 'PHA-SEN-ENVPRO-01',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'sensor',
        productSubgroup: 'env-pro',
        sortOrder: 50,
        price: 32,
        currency: 'EUR',
        priceLabel: '32 €',
        description: 'Advanced sensor module with climate and gas index sensing (VOC) for comprehensive Smart Cloud monitoring.',
        compatibleSkus: ['PHA-BUN-BASIC-001', 'PHA-BUN-PRO-001'],
        requiresCoreUnit: true,
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        sensors: ['temperature', 'humidity', 'pressure', 'air-quality', 'gas-index'],
        image: '/assets/images/env-pro-unit.webp',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Soil Moisture Sensor',
        sku: 'PHA-SEN-EARTH-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'sensor',
        productSubgroup: 'soil-moisture',
        sortOrder: 60,
        price: 11,
        currency: 'EUR',
        priceLabel: '11 €',
        description: 'Resistive substrate moisture sensor for real-time soil wetness feedback. Compatible with all Phasmida Bundles.',
        image: '/assets/images/earth-unit.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        sensors: ['soil-moisture'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Ambient Light Sensor',
        sku: 'PHA-SEN-DLIGHT-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'sensor',
        productSubgroup: 'light-sensor',
        sortOrder: 70,
        price: 14,
        currency: 'EUR',
        priceLabel: '14 €',
        description: 'Digital illuminance sensor with a 1–65,535 lx detection range. Peak sensitivity tuned to human-visible green light.',
        image: '/assets/images/dlight-unit.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        sensors: ['light'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida RGB LED Module',
        sku: 'PHA-ACC-RGBLED-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'accessory',
        productSubgroup: 'rgb-led',
        sortOrder: 80,
        price: 11,
        currency: 'EUR',
        priceLabel: '11 €',
        description: 'Programmable RGB LED unit. Use for photoperiod simulation, visual alert signalling, or ambient accent lighting.',
        image: '/assets/images/rgb-unit.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Port Splitter 1 to 3',
        sku: 'PHA-ACC-HUB-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'accessory',
        productSubgroup: 'hub-splitter',
        sortOrder: 90,
        price: 11,
        currency: 'EUR',
        priceLabel: '11 €',
        description: 'Expand a single connection port into three independent connections. Enables simultaneous attachment of multiple sensors.',
        image: '/assets/images/port-splitter-1-3.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Mini 3A Relay Unit',
        sku: 'PHA-ACC-RELAY-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'accessory',
        productSubgroup: 'relay',
        sortOrder: 100,
        price: 15,
        currency: 'EUR',
        priceLabel: '15 €',
        description: 'Electromechanical actuator for securely triggering higher-voltage external devices like water pumps or lighting.',
        image: '/assets/images/3A-mini-relay.webp', // Add accurate specific product image if one exists
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Controller Cable 100 cm',
        sku: 'PHA-ACC-CABLE100-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'accessory',
        productSubgroup: 'cable',
        sortOrder: 110,
        price: 11,
        currency: 'EUR',
        priceLabel: '11 €',
        description: 'Unbuckled 4-pin controller cable, 100 cm. Extend sensor reach across larger enclosures without risking hardware damage.',
        image: '/assets/images/grove-cable.webp',
        available: true,
        smartComponent: true,
        waitlistOnly: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Controller Cable 50 cm (2-pack)',
        sku: 'PHA-ACC-CABLE50-001',
        category: 'smart-components',
        productLine: 'smart-cloud',
        productGroup: 'accessory',
        productSubgroup: 'cable',
        sortOrder: 120,
        price: 11,
        currency: 'EUR',
        priceLabel: '11 €',
        description: 'Two unbuckled 4-pin controller cables, 50 cm each. Compact routing for sensors in standard terrarium configurations.',
        image: '/assets/images/grove-cable.webp',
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
        locale: 'en',
        name: 'Premium Bio Substrate Mix',
        sku: 'BIO-SHOP-SUBSTRATE-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'substrate',
        sortOrder: 10,
        price: 29.99,
        currency: 'EUR',
        priceLabel: '29.99 €',
        description: '100% natural coconut coir substrate blend with perlite and horticultural charcoal. Formulated for optimal moisture retention, drainage, and long-term biological stability in tropical and subtropical enclosures.',
        image: '/assets/images/bio-substrate.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'White Springtails Culture (50 ml)',
        sku: 'BIO-SHOP-SPRINGTAILS-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'cleanup-crew',
        sortOrder: 20,
        price: 14.99,
        currency: 'EUR',
        priceLabel: '14.99 €',
        description: 'Established tropical springtail culture (Folsomia candida). A clean-up crew essential for bioactive setups — processes waste organics and prevents mould before it establishes. Ships live in a 50 ml container with medium.',
        image: '/assets/images/bio-springtails.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Dwarf White Isopods (25+ individuals)',
        sku: 'BIO-SHOP-ISOPODS-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'cleanup-crew',
        sortOrder: 30,
        price: 19.99,
        currency: 'EUR',
        priceLabel: '19.99 €',
        description: 'Trichorhina tomentosa — the standard detritivore for bioactive terrariums. Small size, high reproductive rate, and suitable for humid and semi-arid enclosures alike. Ships as a starter colony of 25+ individuals.',
        image: '/assets/images/dwarf-white-isopods.webp',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Dried Oak Leaves (500 g)',
        sku: 'BIO-SHOP-OAKLEAF-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'leaf-litter',
        sortOrder: 40,
        price: 9.99,
        currency: 'EUR',
        priceLabel: '9.99 €',
        description: 'Dried and cleaned oak leaf litter. Used as surface cover, humid microhabitat, and a natural food source for isopods and springtails. Sustainably collected, pesticide-free. 500 g bulk pack.',
        image: '/assets/images/bio-oak-leaf.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Phasmida Starter Kit',
        sku: 'BIO-SHOP-KIT-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'starter-kit',
        sortOrder: 50,
        price: 199.99,
        currency: 'EUR',
        priceLabel: '199.99 €',
        description: 'Complete starter setup for a first bioactive terrarium. Includes Premium Bio Substrate Mix (3 L), White Springtails Culture, Dwarf White Isopods, and a curated selection of Oak Leaves and Cork Bark. Everything you need to establish a stable living enclosure.',
        image: '/assets/images/bio-substrate.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const allProducts = [
      ...smartComponents,
      ...bioShopProducts,
    ];
    const productsResult = await db.collection('products').insertMany(allProducts);
    console.log(
      `[Seed] Inserted ${productsResult.insertedCount} products` +
      ` (${smartComponents.length} smart components, ${bioShopProducts.length} bio-shop)`
    );

    const smartCloudContent = {
      key: 'smartcloud-page',
      locale: 'en',
      dashboardFeatures: [
        {
          image: '/assets/images/env-pro-unit.webp',
          title: 'Temperature — live and trended',
          text: 'Current reading, 24-hour min/max and a trend graph per device. Track stable climate data with Phasmida ENV III and ENV Pro sensors.',
          href: '/blog/temperature-live-and-trended',
        },
        {
          image: '/assets/images/pillar-insights.jpg',
          title: 'Humidity — always in range',
          text: 'Real-time relative humidity with daily trend. Set your target range per terrarium and get an email the moment it drifts.',
          href: '/blog/humidity-always-in-range',
        },
        {
          image: '/assets/images/cam-wide.webp',
          title: 'Live camera stream',
          text: 'MJPEG stream from your enclosure, visible only to you. Check on a molt, a hatching, or a feeding — from anywhere with a browser.',
          href: '/blog/live-camera-stream',
        },
        {
          image: '/assets/images/usecase-advanced.jpg',
          title: 'Multi-device overview',
          text: 'One page for every paired module. Status at a glance: online, last reading, alerts active. Collections, not just single terrariums.',
          href: '/blog/multi-device-overview',
        },
      ],
      dashTiles: [
        { label: 'Temperature', value: '26.4°', sub: 'min 24.1 · max 27.8 today', bar: 72 },
        { label: 'Humidity', value: '78%', sub: 'min 61% · max 83% today', bar: 78 },
        { label: 'Pressure / Air quality', value: '1008 hPa', sub: 'ENV III / ENV Pro · stable', bar: 55 },
        { label: 'Device uptime', value: '14 d', sub: 'Last restart 13 Apr', bar: 96 },
        { label: 'Active alerts', value: '1', sub: 'Temp above range · Terrarium 3', color: '#f0a44a' },
        { label: 'Last reading', value: '38 s ago', sub: null, status: 'All devices reporting' },
      ],
      dashDevices: [
        'Medauroidea colony — main',
        'Isopod bioactive — shelf B',
        'Springtail culture — backup',
        'Armadillidium colony — shelf A',
        'Nymph rearing box — batch 3',
      ],
      alertHeader: 'Active alerts — Medauroidea colony',
      alertItems: [
        { ok: false, label: 'Temperature above threshold', sub: '29.1 °C · limit 28.0 °C · since 14:22' },
        { ok: true, label: 'Humidity within range', sub: '76% · range 60–85% · OK' },
        { ok: true, label: 'Device online', sub: 'Last heartbeat 38 s ago' },
      ],
      plans: [
        {
          name: 'Free',
          price: '0 €',
          per: '/ month, always',
          features: ['1 paired device', '7-day sensor history', 'Email alerts', 'Web dashboard'],
          cta: { label: 'Get started free', href: '/register', variant: 'ghostDark' },
        },
        {
          name: 'Keeper',
          price: '3–5 €',
          per: '/ month · exact price set at launch',
          badge: 'Most popular',
          featured: true,
          features: [
            'Up to 5 devices',
            '30-day sensor history',
            'Live camera stream',
            'Email alerts',
            'Free for 6 months with any bundle purchase',
          ],
          cta: { label: 'Get a module — start free', href: '/shop', variant: 'primary' },
          note: 'Pairing code in the box activates 6 months of Keeper automatically.',
        },
        {
          name: 'Advanced',
          price: '8–10 €',
          per: '/ month · exact price set at launch',
          features: [
            'Unlimited devices',
            '90-day sensor history',
            'Live camera stream',
            'Email alerts',
            'For serious breeders and collections',
          ],
          cta: { label: 'Join the waitlist', href: '/register', variant: 'ghostDark' },
        },
      ],
      pairingSteps: [
        {
          n: '1',
          title: 'Receive your Bundle',
          text: 'Every kit ships with a pre-flashed Phasmida Core Module and the sensors you ordered. A unique pairing code is printed on the box insert.',
        },
        {
          n: '2',
          title: 'Claim your Core Module',
          text: 'Log into your account, click "Add Device" and enter the pairing code. The Core Module — and any sensors plugged into it — are claimed to your account instantly.',
        },
        {
          n: '3',
          title: 'Connect to your WiFi',
          text: 'On first boot the module opens a setup hotspot. Connect your phone, enter your home WiFi credentials — done.',
        },
        {
          n: '4',
          title: 'Live in 60 seconds',
          text: 'The module appears in your dashboard with the first reading from every connected sensor. From this point it reports every 60 seconds over MQTT/TLS.',
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.collection('smartcloud_content').insertOne(smartCloudContent);
    console.log('[Seed] Inserted Smart Cloud page content');

    console.log('[Seed] Database seeding completed successfully!');
  } catch (error) {
    console.error('[Seed] Error:', error.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

seedDatabase();
