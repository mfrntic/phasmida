/**
 * Seed script to populate MongoDB with test data
 * Run: node scripts/seed.js
 */

const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/phasmida_public';

function getDatabaseName(connectionString) {
  try {
    const normalizedUri = connectionString.startsWith('mongodb://') || connectionString.startsWith('mongodb+srv://')
      ? connectionString
      : `mongodb://${connectionString}`;
    const parsedUri = new URL(normalizedUri);
    const databaseName = parsedUri.pathname.replace(/^\//, '');

    if (!databaseName) {
      throw new Error('missing database name');
    }

    return decodeURIComponent(databaseName);
  } catch {
    throw new Error(
      'MONGODB_URI must include a database name, e.g. mongodb://localhost:27017/phasmida_public'
    );
  }
}

const DB_NAME = getDatabaseName(MONGO_URI);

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

    // Insert blog categories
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

    // Insert sample blog posts (English)
    const blogPostsEN = await db.collection('blog_posts').insertMany([
      {
        locale: 'en',
        title: 'Getting Started with Cultivation',
        slug: 'getting-started-cultivation',
        category: 'knowledge',
        excerpt: 'Learn the basics of cultivation and best practices for beginners.',
        body: 'This is a comprehensive guide to getting started with cultivation. It covers all the essential steps and best practices...',
        author: 'John Smith',
        publishedAt: new Date('2026-04-20'),
        published: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Common Species Guide',
        slug: 'common-species-guide',
        category: 'species',
        excerpt: 'A detailed guide to the most common species and their characteristics.',
        body: 'Here are the most common species you will encounter in cultivation...',
        author: 'Jane Doe',
        publishedAt: new Date('2026-04-15'),
        published: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        title: 'Optimal Substrate Preparation',
        slug: 'optimal-substrate-preparation',
        category: 'substrate-soil',
        excerpt: 'Learn how to prepare the optimal substrate for maximum yield.',
        body: 'Substrate preparation is crucial for successful cultivation. Here are the steps...',
        author: 'Mike Johnson',
        publishedAt: new Date('2026-04-10'),
        published: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${blogPostsEN.insertedCount} blog posts (EN)`);

    // Insert sample blog posts (Croatian)
    const blogPostsHR = await db.collection('blog_posts').insertMany([
      {
        locale: 'hr',
        title: 'Početak s uzgojem',
        slug: 'pocetak-s-uzgojem',
        category: 'knowledge',
        excerpt: 'Naučite osnove uzgoja i najbolje prakse za početnike.',
        body: 'Ovo je sveobuhvatan vodiču za početak s uzgojem...',
        author: 'Marko Horvat',
        publishedAt: new Date('2026-04-20'),
        published: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'hr',
        title: 'Priprema optimalnog supstrata',
        slug: 'priprema-optimalnog-supstrata',
        category: 'substrate-soil',
        excerpt: 'Naučite kako pripremiti optimalan supstrat za maksimalan prinod.',
        body: 'Priprema supstrata je ključna za uspješan uzgoj...',
        author: 'Ana Horvat',
        publishedAt: new Date('2026-04-12'),
        published: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${blogPostsHR.insertedCount} blog posts (HR)`);

    // Create text index on blog_posts for search functionality
    await db.collection('blog_posts').createIndex({ title: 'text', excerpt: 'text', body: 'text' });
    console.log('[Seed] Created text index on blog_posts');

    // Insert sample products (English)
    const productsEN = await db.collection('products').insertMany([
      {
        locale: 'en',
        name: 'Smart Temperature Sensor',
        sku: 'SMART-TEMP-001',
        category: 'smart-components',
        price: 49.99,
        description: 'Monitor temperature with real-time data and alerts.',
        image: '/products/temp-sensor.jpg',
        available: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Humidity Controller',
        sku: 'SMART-HUM-001',
        category: 'smart-components',
        price: 59.99,
        description: 'Control humidity levels automatically.',
        image: '/products/humidity-controller.jpg',
        available: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'en',
        name: 'Premium Grow Kit',
        sku: 'BIO-SHOP-KIT-001',
        category: 'bio-shop',
        price: 199.99,
        description: 'Complete grow kit with everything you need to get started.',
        image: '/products/grow-kit.jpg',
        available: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${productsEN.insertedCount} products (EN)`);

    // Insert sample products (Croatian)
    const productsHR = await db.collection('products').insertMany([
      {
        locale: 'hr',
        name: 'Pametni senzor temperature',
        sku: 'SMART-TEMP-001',
        category: 'smart-components',
        price: 49.99,
        description: 'Pratite temperaturu s podacima u realnom vremenu i upozorenjima.',
        image: '/products/temp-sensor.jpg',
        available: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        locale: 'hr',
        name: 'Kontroler vlažnosti',
        sku: 'SMART-HUM-001',
        category: 'smart-components',
        price: 59.99,
        description: 'Automatski kontrolirajte razinu vlažnosti.',
        image: '/products/humidity-controller.jpg',
        available: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
    console.log(`[Seed] Inserted ${productsHR.insertedCount} products (HR)`);

    console.log('[Seed] Database seeding completed successfully!');
  } catch (error) {
    console.error('[Seed] Error:', error.message);
    process.exit(1);
  } finally {
    await client.close();
  }
}

seedDatabase();
