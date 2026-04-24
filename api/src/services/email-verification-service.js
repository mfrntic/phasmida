'use strict'

const crypto = require('node:crypto')
const nodemailer = require('nodemailer')
const { ObjectId } = require('mongodb')

function buildTransporter (fastify) {
  const hasSmtpConfig = Boolean(
    fastify.config.SMTP_HOST &&
    fastify.config.SMTP_USER &&
    fastify.config.SMTP_PASS &&
    fastify.config.EMAIL_FROM
  )

  if (!hasSmtpConfig) {
    return null
  }

  return nodemailer.createTransport({
    host: fastify.config.SMTP_HOST,
    port: fastify.config.SMTP_PORT,
    secure: fastify.config.SMTP_SECURE,
    auth: {
      user: fastify.config.SMTP_USER,
      pass: fastify.config.SMTP_PASS
    }
  })
}

function buildEmailVerificationService (fastify, authService) {
  const transporter = buildTransporter(fastify)
  const tokens = () => fastify.mongo.db.collection('email_verification_tokens')

  async function issueToken (user) {
    const rawToken = crypto.randomBytes(32).toString('hex')
    const tokenHash = authService.hashVerificationToken(rawToken)
    const now = new Date()
    const expiresAt = new Date(
      now.getTime() + (fastify.config.EMAIL_VERIFICATION_TOKEN_TTL_MINUTES * 60 * 1000)
    )

    await tokens().insertOne({
      user_id: new ObjectId(user._id),
      token_hash: tokenHash,
      created_at: now,
      expires_at: expiresAt,
      consumed_at: null
    })

    if (transporter) {
      const verificationUrl = `${fastify.config.APP_BASE_URL}/auth/verify-email?token=${rawToken}`
      await transporter.sendMail({
        from: fastify.config.EMAIL_FROM,
        to: user.email,
        subject: 'Verify your email address',
        text: `Verify your account by opening this link: ${verificationUrl}`
      })
    }

    return {
      token: rawToken,
      expires_at: expiresAt,
      email_sent: Boolean(transporter)
    }
  }

  async function consumeToken (rawToken) {
    const now = new Date()
    const tokenHash = authService.hashVerificationToken(rawToken)
    const tokenDoc = await tokens().findOne({ token_hash: tokenHash })

    if (!tokenDoc) {
      return { ok: false, reason: 'TOKEN_INVALID' }
    }

    if (tokenDoc.consumed_at) {
      return { ok: false, reason: 'TOKEN_ALREADY_USED' }
    }

    if (tokenDoc.expires_at <= now) {
      return { ok: false, reason: 'TOKEN_EXPIRED' }
    }

    const updateResult = await tokens().updateOne(
      {
        _id: tokenDoc._id,
        consumed_at: null,
        expires_at: { $gt: now }
      },
      { $set: { consumed_at: now } }
    )

    if (updateResult.modifiedCount !== 1) {
      return { ok: false, reason: 'TOKEN_ALREADY_USED' }
    }

    await authService.markEmailVerified(tokenDoc.user_id)

    return { ok: true }
  }

  return {
    issueToken,
    consumeToken
  }
}

module.exports = {
  buildEmailVerificationService
}
