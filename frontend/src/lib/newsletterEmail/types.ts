/** A received email, whichever provider delivered it. */
export type InboundEmail = {
  to: string[];
  fromAddress: string;
  fromName: string;
  subject: string;
  html: string | null;
  text: string | null;
  /** The Message-ID header (or the provider's id), for dedupe. */
  messageId: string;
  date: Date;
};
