'use strict'

const path = require('path')
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') })

const buildApp = require('./app')

async function start () {
  const app = await buildApp()

  try {
    await app.listen({
      port: parseInt(process.env.PORT || '3000', 10),
      host: '0.0.0.0'
    })
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
