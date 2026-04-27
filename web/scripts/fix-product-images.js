// One-time migration: fix broken product image paths in the database.
// Run with: node --env-file=.env scripts/fix-product-images.js
import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const db = client.db(process.env.MONGO_DB);

const fixes = [
  { match: '/products/temp-sensor.jpg',         replace: '/assets/images/product-sensor-pro.webp' },
  { match: '/products/humidity-controller.jpg',  replace: '/assets/images/product-sensor-env3.jpg' },
  { match: '/products/grow-kit.jpg',             replace: '/assets/images/bio-substrate.jpg' },
];

for (const { match, replace } of fixes) {
  const result = await db.collection('products').updateMany(
    { image: match },
    { $set: { image: replace } }
  );
  console.log(`${match} → ${replace}  (matched: ${result.matchedCount}, modified: ${result.modifiedCount})`);
}

await client.close();
console.log('Done.');
