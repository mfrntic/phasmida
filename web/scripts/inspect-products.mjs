import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function run() {
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const db = client.db();
    const products = await db.collection('products')
      .find({ locale: 'en', productLine: 'smart-cloud' })
      .sort({ sortOrder: 1 })
      .project({ sku: 1, name: 1, productGroup: 1, _id: 0 })
      .toArray();

    const counts = products.reduce((acc, p) => {
      acc[p.productGroup] = (acc[p.productGroup] || 0) + 1;
      return acc;
    }, {});

    console.log('--- PRODUCT COUNTS BY GROUP ---');
    console.log(JSON.stringify(counts, null, 2));
    console.log('\n--- ORDERED PRODUCT LIST ---');
    console.log(JSON.stringify(products, null, 2));
  } catch (err) {
    console.error(err);
  } finally {
    await client.close();
  }
}

run();
