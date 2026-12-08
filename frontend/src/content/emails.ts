/**
 * Plain-text emails sent through Resend (src/lib/authEmail.ts). Listed on
 * /dev/copy (dev only) with sample values.
 */
export const emailCopy = {
  magicLink: {
    subject: 'Sign in to Komorebi',
    text: (url: string) =>
      `Open this link to sign in to Komorebi Reader:\n${url}\n\nUsing Komorebi from your home screen? Copy the link and paste it into the email field there.\n\nThe link works once and expires in 15 minutes. If you did not ask for it, you can ignore this email.`,
  },
  feedback: {
    subject: (from: string) => `Komorebi feedback from ${from}`,
    text: (message: string, details: string) => `${message}\n\n---\n${details}`,
    /** The lines under the message, for the operator. */
    details: {
      from: (email: string) => `From: ${email}`,
      sentFromApp: 'Sent from: the app (Menu > Info)',
      sentFromLanding: 'Sent from: the landing page',
      signedIn: (id: string, email: string) => `Signed in: yes, user ${id} (${email})`,
      signedOut: 'Signed in: no',
      browser: (agent: string) => `Browser: ${agent}`,
      unknown: 'unknown',
    },
  },
} as const;
