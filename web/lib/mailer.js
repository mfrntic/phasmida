import nodemailer from 'nodemailer';
import { config } from '@/lib/config';

let transporter = null;

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function assertContactEmailConfig() {
  const missing = [];

  if (!config.smtpHost) missing.push('SMTP_HOST');
  if (!config.smtpPort) missing.push('SMTP_PORT');
  if (!config.smtpUser) missing.push('SMTP_USER');
  if (!config.smtpPass) missing.push('SMTP_PASS');
  if (!config.emailFrom) missing.push('EMAIL_FROM');
  if (!config.contactSupportEmail) missing.push('CONTACT_SUPPORT_EMAIL');

  if (missing.length > 0) {
    throw new Error(`Contact email is not configured. Missing: ${missing.join(', ')}`);
  }
}

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  assertContactEmailConfig();

  transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass,
    },
  });

  return transporter;
}

export async function sendContactSubmissionNotification({
  name,
  email,
  subject,
  message,
  locale,
  ip,
  userAgent,
  createdAt,
}) {
  const activeTransporter = getTransporter();

  const submittedAt = createdAt instanceof Date ? createdAt.toISOString() : new Date().toISOString();

  const text = [
    'New contact form submission',
    '',
    `Name: ${name}`,
    `Email: ${email}`,
    `Locale: ${locale}`,
    `Subject: ${subject}`,
    `Submitted at: ${submittedAt}`,
    `IP: ${ip || 'unknown'}`,
    `User-Agent: ${userAgent || 'unknown'}`,
    '',
    'Message:',
    message,
  ].join('\n');

  const html = `
    <h2>New contact form submission</h2>
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Locale:</strong> ${escapeHtml(locale)}</p>
    <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
    <p><strong>Submitted at:</strong> ${escapeHtml(submittedAt)}</p>
    <p><strong>IP:</strong> ${escapeHtml(ip || 'unknown')}</p>
    <p><strong>User-Agent:</strong> ${escapeHtml(userAgent || 'unknown')}</p>
    <hr />
    <p><strong>Message:</strong></p>
    <p>${escapeHtml(message).replaceAll('\n', '<br />')}</p>
  `;

  try {
    await activeTransporter.sendMail({
      from: config.emailFrom,
      to: config.contactSupportEmail,
      replyTo: email,
      subject: `[Phasmida Contact] ${subject}`,
      text,
      html,
    });
  } catch (error) {
    const emailError = new Error(`Contact email delivery failed: ${error.message}`);
    emailError.name = 'EmailDeliveryError';
    throw emailError;
  }
}