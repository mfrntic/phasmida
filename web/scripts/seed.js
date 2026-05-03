/**
 * Seed script to populate MongoDB with test data
 * Run: node --env-file=.env scripts/seed.js 
 */

const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://phasmida:K9pL2%21nZ8%24vM1qR@mongodb.monachus-informatika.hr:27017/?tls=true&authSource=phasmida';
const DB_NAME = process.env.MONGO_DB || 'phasmida';
const FULL_RESET = process.env.SEED_FULL_RESET === 'true';

async function seedDatabase() {
  const client = new MongoClient(MONGO_URI);

  try {
    await client.connect();
    console.log('[Seed] Connected to MongoDB');

    const db = client.db(DB_NAME);

    // Clear only content collections that this script re-seeds.
    await db.collection('web.blog_categories').deleteMany({});
    await db.collection('web.blog_posts').deleteMany({});
    await db.collection('web.products').deleteMany({});

    if (FULL_RESET) {
      // Operational/user collections are never wiped unless explicitly requested.
      await db.collection('web.waitlist_entries').deleteMany({});
      await db.collection('web.contact_submissions').deleteMany({});
      await db.collection('web.newsletter_subscriptions').deleteMany({});
      console.log('[Seed] Cleared content + operational collections (SEED_FULL_RESET=true)');
    } else {
      console.log('[Seed] Cleared content collections only (web.blog_categories, web.blog_posts, web.products)');
      console.log('[Seed] Preserved operational collections. Set SEED_FULL_RESET=true only when intentionally wiping all data.');
    }

    // ──────────────────────────────────────────────────────────
    // BLOG CATEGORIES
    // ──────────────────────────────────────────────────────────
    const categories = await db.collection('web.blog_categories').insertMany([
      { name: 'Knowledge', slug: 'knowledge', description: 'Beginner-to-advanced terrarium know-how and practical workflows' },
      { name: 'Biology', slug: 'biology', description: 'Species biology, behavior, ecosystem dynamics, and evidence-based care' },
      { name: 'Phasmida Smart Cloud', slug: 'phasmida-smart-cloud', description: 'Device telemetry, monitoring strategy, and real operational insights' },
    ]);
    console.log(`[Seed] Inserted ${categories.insertedCount} blog categories`);

    // ──────────────────────────────────────────────────────────
    // BLOG POSTS
    // ──────────────────────────────────────────────────────────
    const blogPosts = await db.collection('web.blog_posts').insertMany([
      // KNOWLEDGE (3)
      {
        locale: 'en',
        title: 'Getting Started with Terrarium Cultivation',
        slug: 'getting-started-cultivation',
        category: 'knowledge',
        excerpt: 'Your first month with a terrarium is where most problems are quietly born. Here is the calm, boring routine that prevents them — and why it works better than any clever shortcut.',
        body: 'Almost every keeper I have talked to remembers their first month the same way: the setup looked beautiful, the animals seemed fine, and then something went wrong that they did not see coming. Mold on a corner of the substrate. A failed molt. Leaves drying out two days faster than expected. None of it was bad luck. It was the setup quietly telling them which assumption was wrong.\n\nThe trick at the start is not to be clever. It is to be consistent. Pick a target range for temperature, humidity, and airflow, then leave the design alone long enough to actually see how it behaves. Most keepers change three things at once, panic, change three more, and then have no idea what helped.\n\nWhat I would do in the first month: check the enclosure once a day, always at roughly the same time. Look at the leaves before you look at the animals — wilting tells you about humidity and airflow before the animals show stress. Mist a little less than you think you should, and watch how long it takes the glass to clear. Write down what you did and what changed the next day, even if it feels excessive. After three or four weeks you will stop guessing and start recognizing patterns, and that is the real beginning of the hobby.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-28'),
        published: true,
        image: '/assets/images/blog-stock/stock-terrarium-lush-06.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Ventilation vs Humidity: How to Balance Both',
        slug: 'ventilation-vs-humidity-balance',
        category: 'knowledge',
        excerpt: 'Airflow and humidity are not enemies, even though half the internet treats them that way. Here is how I think about the balance after years of getting it wrong.',
        body: 'For a long time I treated ventilation and humidity like a tug of war: open more vents and lose moisture, close them and risk mold. It took me a while to realize that the framing itself was the problem. They are not opposites. They are two settings on the same dial, and the air in the enclosure is what reacts to both.\n\nWhat actually causes trouble is stagnant wet air. Not high humidity by itself, not strong airflow by itself — the combination of moisture that has nowhere to go. That is when mold appears in the same corner every week, and that is when sensitive species suddenly look stressed even though the readings on paper look fine.\n\nMy rule of thumb now is simple: fix the air first, then bring the humidity back. If there is a dead zone in the enclosure, no amount of misting will save it. Once the airflow is honest, I add moisture back through shorter, more frequent mistings rather than one big soaking, and I check the substrate by feel, not just by number. The readings catch up to the reality, not the other way around.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-27'),
        published: true,
        image: '/assets/images/pillar-awareness.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Preventing Molting Failures in Captive Phasmids',
        slug: 'preventing-molting-failures',
        category: 'knowledge',
        excerpt: 'A failed molt is heartbreaking the first time, and avoidable most of the time. The fix is rarely about the species — it is about height, timing, and leaving the animal alone.',
        body: 'The first failed molt I ever saw was on an animal I had been checking on every hour. I thought attention was care. It was not. Phasmids molt by hanging, fully extended, and they need vertical room and a grip surface they trust. If the enclosure is too short, or the only good spot is right under a vent, the animal will try anyway and pay the price.\n\nThe usual advice is to keep the enclosure at least roughly three times the body length tall, and that holds up well in practice. What people talk about less is timing. Humidity does not need to be permanently high — it needs to be right in the window when the animal is preparing. A short bump in moisture the evening before is often safer than weeks of damp, stagnant air.\n\nThe hardest part is doing nothing. When you see an animal getting ready to molt, stop opening the lid. Stop moving branches. Stop misting directly. Even small vibrations can interrupt the sequence, and once a molt is interrupted there is rarely a way to rescue it. Patience is genuinely the technique here.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-26'),
        published: true,
        image: '/assets/images/problem-wrong.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },

      // BIOLOGY (3)
      {
        locale: 'en',
        title: 'Phasmatodea: A Practical Species Guide',
        slug: 'phasmatodea-species-guide',
        category: 'biology',
        excerpt: 'Most species guides read like a textbook. This one is for keepers who want to know which biological details actually change what they do day to day.',
        body: 'Stick and leaf insects are famous for one thing: looking like the plants around them. That is the part everyone falls in love with. But after a few months of keeping them, the camouflage is not what shapes your routine. The biology underneath is.\n\nPhasmids vary enormously across lineages. Some species are happy with low humidity and almost any leaf you put in front of them. Others are picky to the point that the wrong host plant will quietly kill them over weeks. Some drop eggs from a perch and forget about them; others actively place them in substrate and need a very different floor design as a result.\n\nWhen I read a species description now, I skip past the visual notes and look for three things: how it molts, how it drinks, and what it actually eats in captivity versus in the wild. Those three answers tell me almost everything about how the enclosure should be built. Camouflage is the marketing. Functional biology is the husbandry.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-18'),
        published: true,
        image: '/assets/images/blog-stock/stock-stick-camouflage-01.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Optimal Substrate Preparation',
        slug: 'optimal-substrate-preparation',
        category: 'biology',
        excerpt: 'Substrate is the part of the enclosure that does the most work and gets the least credit. Get it right and the whole system becomes quietly stable.',
        body: 'When I started, I treated substrate like decoration. Something that looked nice at the bottom of the tank. It took one heavy misting and a layer of mud at the bottom of an enclosure to teach me that substrate is actually a living layer, and the way it behaves under water and over time matters more than how it looks on day one.\n\nA good mix does three things at once: it holds moisture without turning into a puddle, it lets air through so roots and microorganisms can breathe, and it gives detritivores like springtails and isopods something to actually live in. If any of those three break down, the whole system starts to wobble.\n\nWhat I look for now is a mix that still feels loose and crumbly after a month of regular misting. If I press it and water runs out, it is too wet. If it has hardened into a crust, the airflow underneath is gone. The cleanest indicator is the cleanup crew — when isopods and springtails are visibly active in the substrate, the substrate is doing its job. When they disappear into hiding for days, something underneath has changed and it is worth investigating before the animals show it.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-17'),
        published: true,
        image: '/assets/images/blog-stock/stock-terrarium-green-04.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'The Soil Food Web Inside a Terrarium',
        slug: 'soil-food-web-inside-terrarium',
        category: 'biology',
        excerpt: 'A terrarium floor is a tiny ecosystem doing real work. Once you see the food web underneath, you stop fighting it and start cooperating with it.',
        body: 'There is a small forest floor in every healthy enclosure. It does not look like much — a bit of leaf litter, some isopods scuttling around, a few springtails on the glass at night — but underneath it the same cycle is running that runs in any real soil. Things die, get broken down, and feed the next layer.\n\nFor a long time I assumed I had to manage all of that myself. Pick out frass, replace litter, scrub corners. The result was always the same: a few weeks of looking very clean, followed by a sudden imbalance because I had stripped out the organisms that were doing the actual work.\n\nNow I think of the enclosure floor as a small employee I am paying in moisture and dead leaves. As long as I keep those two things steady, decomposers handle nutrient cycling, mold pressure stays manageable, and waste spikes are rare. The work I used to do every weekend mostly disappears. Resetting the substrate becomes a last resort, not a routine.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-16'),
        published: true,
        image: '/assets/images/bio-substrate.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },

      // PHASMIDA SMART CLOUD (3)
      {
        locale: 'en',
        title: 'Why Generic Sensors Are Not Enough',
        slug: 'why-generic-sensors-fail-terrariums',
        category: 'phasmida-smart-cloud',
        excerpt: 'A cheap sensor in the wrong spot will lie to you confidently for weeks. The hardware is rarely the problem — placement and context are.',
        body: 'I used to think more sensors meant more truth. Buy a few off the shelf, stick them in the enclosure, watch the numbers. The numbers were always there. They were just not always real.\n\nThe first time I noticed, a humidity sensor was reporting a perfectly stable 80 percent while the leaves on the other side of the same enclosure were curling from dryness. The sensor was sitting near a misting nozzle and was basically measuring its own microclimate. The reading was technically correct and completely useless.\n\nIn an enclosed habitat, where you put the probe matters as much as which probe you bought. Avoid spots right under vents, right next to heating elements, or anywhere condensation pools. Try to measure where the animal actually spends time, not where the cable was easiest to route. If you ever feel like the sensor and the enclosure are telling you two different stories, trust the enclosure first and go look at the sensor second. It is almost always a placement issue, not a hardware one.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-08'),
        published: true,
        image: '/assets/images/blog-stock/stock-analytics-dashboard-08.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Smart Cloud in a Controlled Growing Environment',
        slug: 'smart-cloud-controlled-growing',
        category: 'phasmida-smart-cloud',
        excerpt: 'The same monitoring habits that keep terrariums stable work surprisingly well in any small controlled space — a grow tent, a propagation shelf, a quiet corner with plants.',
        body: 'People sometimes ask whether the Smart Cloud setup is overkill for something that is not a terrarium. A single grow tent. A propagation shelf. A small mushroom space. My honest answer is that the hardware does not really care what is inside the box. The discipline behind it is what does the work.\n\nThe pattern is the same in all of them. You decide what range you want to stay inside. You watch the trend long enough to know what normal looks like for that specific space. Then you act early on the small drifts instead of late on the big ones.\n\nWhat I have noticed is that people who run terrariums with this mindset tend to apply it almost automatically when they expand into other indoor growing. The numbers feel familiar, the alerts feel familiar, and the instinct of catching a slow drift before it becomes a crisis transfers cleanly. The point was never to collect more data. The point was to make small interventions on time.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-07'),
        published: true,
        image: '/assets/images/blog-stock/stock-terrarium-indoor-07.jpg',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Temperature - Live and Trended',
        slug: 'temperature-live-and-trended',
        category: 'phasmida-smart-cloud',
        excerpt: 'A single temperature reading rarely tells you the truth about an enclosure. The trend over the last day almost always does.',
        body: 'Live readings are addictive. You open the app, the number looks fine, you close the app. That is the dangerous loop. The current value can sit comfortably in range while the enclosure is slowly drifting toward a problem you will not notice until it is already there.\n\nWhat changed how I monitor temperature was getting used to looking at the 24-hour trend before reacting to anything. A spike that came back down in twenty minutes is rarely worth touching. A slow climb of a degree per hour, even if the value is still technically fine, almost always is.\n\nNow my routine is boringly simple. Glance at the live number. Then look at the line. If the line is calm, the enclosure is calm. If the line is climbing, falling, or showing the same dip every afternoon, something in the room or in the setup is doing it on a schedule, and that pattern is the real signal.',
        author: 'Phasmida Team',
        publishedAt: new Date('2026-04-06'),
        published: true,
        image: '/assets/images/env-pro-unit.webp',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${blogPosts.insertedCount} blog posts`);

    // Create text index on web.blog_posts for search functionality
    await db.collection('web.blog_posts').createIndex({ title: 'text', excerpt: 'text', body: 'text' });
    console.log('[Seed] Created text index on web.blog_posts');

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
        name: 'White Springtails Culture (150 ml)',
        sku: 'BIO-SHOP-SPRINGTAILS-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'cleanup-crew',
        sortOrder: 10,
        price: 14.99,
        currency: 'EUR',
        priceLabel: '14.99 €',
        description: 'Established tropical springtail culture. A clean-up crew essential for bioactive setups — processes waste organics and prevents mould before it establishes. Ships live in a 150 ml container with medium.',
        image: '/assets/images/bio-springtails.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Dwarf White Isopods (150 ml)',
        sku: 'BIO-SHOP-ISOPODS-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'cleanup-crew',
        sortOrder: 20,
        price: 19.99,
        currency: 'EUR',
        priceLabel: '19.99 €',
        description: 'Trichorhina tomentosa — the standard detritivore for bioactive terrariums. Small size, high reproductive rate, and suitable for humid and semi-arid enclosures alike. Ships live in a 150 ml container with medium.',
        image: '/assets/images/dwarf-white-isopods.webp',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Premium Oak Leaf Litter (1.3 L)',
        sku: 'BIO-SHOP-OAKLEAF-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'leaf-litter',
        sortOrder: 30,
        price: 9.99,
        currency: 'EUR',
        priceLabel: '9.99 €',
        description: 'Dried and cleaned oak (Quercus robur) leaf litter. Used as surface cover, humid microhabitat, and a natural food source for isopods and springtails. Sustainably collected, pesticide-free.',
        image: '/assets/images/premium-oak-litter.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Premium Forest Floor Humus (1.3 L)',
        sku: 'BIO-SHOP-FOREST-FLOOR-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'substrate',
        sortOrder: 40,
        price: 9.99,
        currency: 'EUR',
        priceLabel: '9.99 €',
        description: 'Rich, organic humus collected from undisturbed forest floors. Ideal for bioactive substrate. Sterilised layers, providing nutrients and fostering beneficial microfauna. Free of pesticides and contaminants.',
        image: '/assets/images/premium-forest-humus.jpg',
        available: true,
        smartComponent: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Dwarf pine (Pinus mugo) cones (1 L)',
        sku: 'BIO-SHOP-PINE-CONE-001',
        category: 'bio-shop',
        productLine: 'bio-shop',
        productGroup: 'bio-supply',
        productSubgroup: 'substrate',
        sortOrder: 50,
        price: 9.99,
        currency: 'EUR',
        priceLabel: '9.99 €',
        description: 'Sterilised dwarf pine cones, ideal for drainage layers in bioactive setups or as a naturalistic surface cover. Sustainably sourced from alpine regions, free of pesticides and contaminants.',
        image: '/assets/images/dwarf-pine-cones.jpg',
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
    const productsResult = await db.collection('web.products').insertMany(allProducts);
    console.log(
      `[Seed] Inserted ${productsResult.insertedCount} products` +
      ` (${smartComponents.length} smart components, ${bioShopProducts.length} bio-shop)`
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
