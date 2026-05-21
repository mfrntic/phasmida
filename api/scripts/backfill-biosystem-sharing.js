'use strict'

const path = require('path')
const { MongoClient } = require('mongodb')

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') })

async function main () {
  if (!process.env.MONGO_URI || !process.env.MONGO_DB) {
    console.error('MONGO_URI and MONGO_DB must be set in environment/.env')
    process.exit(1)
  }

  const client = new MongoClient(process.env.MONGO_URI)

  try {
    await client.connect()
    const db = client.db(process.env.MONGO_DB)
    const systems = db.collection('bioactive_systems')

    const updateResult = await systems.updateMany(
      {
        $or: [
          { is_public: { $exists: false } },
          { public_slug: { $exists: false } },
          { public_author_name: { $exists: false } },
          { shared_at: { $exists: false } }
        ]
      },
      {
        $set: {
          is_public: false,
          public_slug: null,
          public_author_name: null,
          shared_at: null
        }
      }
    )

    console.log('Biosystem sharing backfill completed.')
    console.log(JSON.stringify({
      matchedCount: updateResult.matchedCount,
      modifiedCount: updateResult.modifiedCount
    }, null, 2))
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
