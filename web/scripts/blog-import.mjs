#!/usr/bin/env node
/**
 * Import markdown blog posts from content/blog-posts into web.blog_posts and
 * publish them with the date from their frontmatter (backdating).
 *
 * Usage (from web/):
 *   node --env-file=.env scripts/blog-import.mjs              dry run, shows what would happen
 *   node --env-file=.env scripts/blog-import.mjs --write      insert missing posts as DRAFTS
 *   node --env-file=.env scripts/blog-import.mjs --publish    publish existing posts with their frontmatter date
 *
 * Workflow: --write → finish posts in the admin editor (screenshots, real data)
 *           → --publish. Do NOT use the editor's Publish button for these posts:
 *           it stamps the current date. Later edits in the editor keep the date.
 *
 * --publish refuses any post whose stored body still contains [[...]] placeholders.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

const here = path.dirname(fileURLToPath(import.meta.url));
const POSTS_DIR = path.resolve(here, '../content/blog-posts');
const PLACEHOLDER_RE = /\[\[(SCREENSHOT|CHART|DATA)[^\]]*\]\]|EDITOR NOTE/;

const args = new Set(process.argv.slice(2));
const mode = args.has('--publish') ? 'publish' : args.has('--write') ? 'write' : 'dry-run';

function parseFrontmatter(raw, file) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error(`${file}: missing frontmatter`);
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (/^".*"$/.test(value)) value = value.slice(1, -1).replace(/\\"/g, '"');
    meta[m[1]] = value;
  }
  for (const key of ['title', 'slug', 'excerpt', 'category', 'publishedAt']) {
    if (!meta[key]) throw new Error(`${file}: frontmatter "${key}" is required`);
  }
  const date = new Date(meta.publishedAt);
  if (Number.isNaN(date.getTime())) throw new Error(`${file}: invalid publishedAt "${meta.publishedAt}"`);
  if (date > new Date()) throw new Error(`${file}: publishedAt is in the future`);
  return { meta: { ...meta, publishedAt: date }, body: match[2].trim() + '\n' };
}

function loadPosts() {
  return fs.readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((file) => ({ file, ...parseFrontmatter(fs.readFileSync(path.join(POSTS_DIR, file), 'utf8'), file) }));
}

async function main() {
  const { MONGODB_URI, MONGO_DB } = process.env;
  if (!MONGODB_URI || !MONGO_DB) throw new Error('MONGODB_URI and MONGO_DB must be set (run with --env-file=.env)');

  const posts = loadPosts();
  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  await client.connect();
  try {
    const db = client.db(MONGO_DB);
    const collection = db.collection('web.blog_posts');
    const categories = await db.collection('web.blog_categories').find({}, { projection: { slug: 1 } }).toArray();
    const categorySlugs = new Set(categories.map((c) => c.slug));

    console.log(`Mode: ${mode}  (db: ${MONGO_DB}, ${posts.length} post files)\n`);

    for (const { file, meta, body } of posts) {
      const existing = await collection.findOne({ slug: meta.slug });
      const label = `${meta.publishedAt.toISOString().slice(0, 10)}  ${meta.slug}`;

      if (!categorySlugs.has(meta.category)) {
        console.log(`✗ ${label}: category "${meta.category}" does not exist. Available: ${[...categorySlugs].join(', ') || '(none)'}`);
        continue;
      }

      if (mode === 'publish') {
        if (!existing) { console.log(`✗ ${label}: not in database yet, run --write first`); continue; }
        if (PLACEHOLDER_RE.test(existing.body || '')) {
          console.log(`✗ ${label}: body still contains placeholders or the editor note, finish it in the editor first`);
          continue;
        }
        await collection.updateOne({ _id: existing._id }, {
          $set: { published: true, publishedAt: meta.publishedAt, createdAt: meta.publishedAt, updatedAt: new Date() },
        });
        console.log(`✓ ${label}: published, dated ${meta.publishedAt.toISOString()}`);
        continue;
      }

      const cover = meta.cover
        ? [{ url: meta.cover, name: path.basename(meta.cover), alt: meta.coverAlt || null, isCover: true }]
        : [];

      // Drafts this script created and nobody edited since can be refreshed from the file.
      const refreshable = existing && !existing.published && existing.updatedBy === 'blog-import-script';
      if (existing && !refreshable) {
        console.log(`• ${label}: already exists (${existing.published ? 'published' : 'draft, edited in admin'}), left untouched`);
        continue;
      }

      if (mode === 'dry-run') {
        console.log(`${existing ? '~' : '+'} ${label}: would be ${existing ? 'refreshed' : 'inserted'} as draft (${file})`);
        continue;
      }

      if (existing) {
        await collection.updateOne({ _id: existing._id }, {
          $set: {
            title: meta.title,
            excerpt: meta.excerpt,
            body,
            category: meta.category,
            author: meta.author || 'Phasmida Team',
            image: cover[0]?.url || null,
            imageName: cover[0]?.name || null,
            images: cover,
            createdAt: meta.publishedAt,
            updatedAt: new Date(),
          },
        });
        console.log(`~ ${label}: draft refreshed from ${file}`);
        continue;
      }
      await collection.insertOne({
        title: meta.title,
        slug: meta.slug,
        excerpt: meta.excerpt,
        body,
        category: meta.category,
        author: meta.author || 'Phasmida Team',
        image: cover[0]?.url || null,
        imageName: cover[0]?.name || null,
        images: cover,
        published: false,
        publishedAt: null,
        locale: 'en',
        createdAt: meta.publishedAt,
        updatedAt: new Date(),
        updatedBy: 'blog-import-script',
        publishedBy: null,
      });
      console.log(`+ ${label}: inserted as draft`);
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
