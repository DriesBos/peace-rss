import 'server-only';

import { Resend } from 'resend';

let resend: Resend | null = null;

function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  resend ??= new Resend(process.env.RESEND_API_KEY);
  return resend;
}

function fromAddress(): string {
  return process.env.AUTH_EMAIL_FROM || 'Komorebi Reader <no-reply@komorebi-reader.com>';
}

async function send(to: string, subject: string, text: string) {
  const client = getResend();
  if (!client) {
    // Local development without Resend: log the link instead of sending.
    console.warn(`[auth email] RESEND_API_KEY not set. To: ${to}\n${subject}\n${text}`);
    return;
  }

  const { error } = await client.emails.send({
    from: fromAddress(),
    to,
    subject,
    text,
  });
  if (error) {
    console.error('[auth email] Resend error:', error);
    throw new Error('Failed to send email');
  }
}

export function sendMagicLinkEmail(to: string, url: string) {
  return send(
    to,
    'Sign in to Komorebi',
    `Open this link to sign in to Komorebi Reader:\n${url}\n\nUsing Komorebi from your home screen? Copy the link and paste it into the email field there.\n\nThe link works once and expires in 15 minutes. If you did not ask for it, you can ignore this email.`,
  );
}

/** Where feedback goes (FEEDBACK_TO), defaulting to the contact address. */
function feedbackTo(): string {
  return process.env.FEEDBACK_TO || 'hello@driesbos.com';
}

/**
 * Emails a feedback message to the operator, with Reply-To set to the sender.
 * 'unconfigured' when there's no Resend key (logged instead, for local dev).
 */
export async function sendFeedbackEmail(options: {
  from: string;
  message: string;
  details: string[];
}): Promise<'sent' | 'unconfigured'> {
  const client = getResend();
  const subject = `Komorebi feedback from ${options.from}`;
  const text = `${options.message}\n\n---\n${options.details.join('\n')}`;
  if (!client) {
    console.warn(`[feedback] RESEND_API_KEY not set. To: ${feedbackTo()}\n${subject}\n${text}`);
    return 'unconfigured';
  }
  const { error } = await client.emails.send({
    from: fromAddress(),
    to: feedbackTo(),
    replyTo: options.from,
    subject,
    text,
  });
  if (error) {
    console.error('[feedback] Resend error:', error);
    throw new Error('Failed to send feedback');
  }
  return 'sent';
}
