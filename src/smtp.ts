import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { getImapConfig, type Account } from './imap.js';

function getSmtpTransport(account: Account = 'yahoo') {
  if (account === 'custom') {
    const host = process.env['CUSTOM_SMTP_HOST'];
    const email = process.env['CUSTOM_EMAIL'];
    const password = process.env['CUSTOM_PASSWORD'];
    if (!host || !email || !password) {
      throw new Error('Custom SMTP account not configured. Set CUSTOM_EMAIL, CUSTOM_PASSWORD, and CUSTOM_SMTP_HOST in your environment.');
    }
    return nodemailer.createTransport({
      host,
      port: parseInt(process.env['CUSTOM_SMTP_PORT'] ?? '587'),
      secure: false, // STARTTLS
      auth: { user: email, pass: password },
      tls: { rejectUnauthorized: false }, // allow self-signed certs on self-hosted servers
    });
  }
  const email = process.env['YAHOO_EMAIL'];
  const password = process.env['YAHOO_APP_PASSWORD'];
  if (!email || !password) {
    throw new Error('Yahoo account not configured. Set YAHOO_EMAIL and YAHOO_APP_PASSWORD in your environment.');
  }
  return nodemailer.createTransport({
    host: 'smtp.mail.yahoo.com',
    port: 587,
    secure: false,
    auth: { user: email, pass: password },
  });
}

function getSenderEmail(account: Account = 'yahoo'): string {
  return account === 'custom'
    ? (process.env['CUSTOM_EMAIL'] ?? '')
    : (process.env['YAHOO_EMAIL'] ?? '');
}

export async function sendEmail(
  to: string,
  subject: string,
  body: string,
  account: Account = 'yahoo',
): Promise<string> {
  const transporter = getSmtpTransport(account);
  const info = await transporter.sendMail({
    from: getSenderEmail(account),
    to,
    subject,
    text: body,
  });
  return info.messageId;
}

export async function createDraft(
  to: string,
  subject: string,
  body: string,
  account: Account = 'yahoo',
): Promise<string> {
  const client = new ImapFlow(getImapConfig(account));
  await client.connect();

  const from = getSenderEmail(account);
  const rawMessage = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=UTF-8`,
    ``,
    body,
  ].join('\r\n');

  await client.append('Drafts', Buffer.from(rawMessage), ['\\Draft', '\\Seen']);
  await client.logout();

  return `Draft created: "${subject}" to ${to}`;
}
