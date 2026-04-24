'use strict'

const path = require('path')
const bcrypt = require('bcryptjs')
const { MongoClient } = require('mongodb')

require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') })

async function main () {
  const email = process.argv[2]
  const password = process.argv[3]

  if (!email || !password) {
    console.error('Usage: npm run bootstrap:admin -- <email> <password>')
    process.exit(1)
  }

  if (!process.env.MONGO_URI || !process.env.MONGO_DB) {
    console.error('MONGO_URI and MONGO_DB must be set in environment/.env')
    process.exit(1)
  }

  const client = new MongoClient(process.env.MONGO_URI)

  try {
    await client.connect()
    const db = client.db(process.env.MONGO_DB)
    const users = db.collection('users')

    await users.createIndex({ email: 1 }, { unique: true })

    const normalizedEmail = email.trim().toLowerCase()
    const passwordHash = await bcrypt.hash(password, 12)
    const now = new Date()

    const result = await users.findOneAndUpdate(
      { email: normalizedEmail },
      {
        $set: {
          password_hash: passwordHash,
          role: 'admin',
          email_verified: true,
          email_verified_at: now,
          updated_at: now
        },
        $setOnInsert: {
          created_at: now
        }
      },
      { upsert: true, returnDocument: 'after' }
    )

    console.log(`Admin user ready: ${result.email}`)
  } finally {
    await client.close()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
