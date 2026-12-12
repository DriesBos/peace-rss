# Newsletters by email

Every user gets one private address made of three words, like
`palm-orange-bike@in.komorebi-reader.com`. They sign up to newsletters with
it. Each sender that writes to it becomes a feed with its last 50 emails, so
newsletters show up as normal posts. Miniflux has no email intake of its own,
so the app serves the feeds, the same way it does for web feeds (docs/WEB-FEEDS.md).

## Flow

1. Add feed > Newsletter shows the address with a copy button;
   Settings > Newsletters shows it too, with "New address". `GET /api/newsletters/address` makes it on first use; "New
   address" (`POST`, after a confirm) replaces it and the old one is dropped.
   Only the address changes: existing sender feeds, posts and tags stay, and
   a sender keeps its feed when it writes to the new address.
2. Mail for `in.komorebi-reader.com` goes to Resend (MX record). Resend calls
   `POST /api/newsletters/inbound` with an `email.received` event. That event
   has no body, only metadata.
3. The route checks the signature, finds the user by the recipient address,
   then skips blocked senders and users over 50 emails in the last hour.
   Only then does it fetch the full email from Resend
   (`GET /emails/receiving/{id}`).
4. The email is stored under its sender (`newsletter_sender`,
   `newsletter_item`), once per Message-ID. Only the newest 50 per sender
   are kept.
5. The first email from a new sender subscribes Miniflux to
   `/feeds/newsletter/<token>` (title = sender name). Later emails ask
   Miniflux to refresh that feed. Either way the reader mirror syncs straight
   after, so the post shows up within seconds.

Confirmation ("double opt-in") emails are ordinary posts: open one and tap
the link. Mail to an unknown address gets a 200 and is dropped.

When a user deletes a sender's feed, the sender is blocked and its emails
deleted. Later mail from that address is dropped. The user should still
unsubscribe at the newsletter.

## Limits

- 50 emails kept per sender; older ones are deleted when a new one arrives.
- 50 emails per address per hour; the rest are dropped (logged).
- HTML over 2 MB is dropped and the plain text is used instead. Remote
  images stay remote; inline (cid:) images and 1×1 tracking pixels are
  removed. Scripts, styles, forms and frames are stripped before storing,
  and Miniflux sanitises again when it reads the feed.
- Webhook events over 256 KB are refused.

## Cost

Resend's free plan is 3,000 emails a month and 100 a day, shared with the
sign-in links. Per https://resend.com/pricing (Dec 2026) each received email
counts toward the monthly quota; it isn't clear whether it also counts toward
the 100-a-day limit. Pro is $20/month for 50,000 emails with no daily limit.
Receiving on a domain is included on every plan; Resend's separate "Inboxes"
product ($1/inbox) isn't used here, since every address on the domain reaches
the one webhook. A user who follows 10 daily
newsletters uses ~300 a month on their own, so this feature will need the
paid plan (Pro, 50k/month) once a handful of people use it. The hourly limit
stops one spammed address from using up the quota and blocking sign-in links.
If cost becomes a problem, swap the provider: Cloudflare Email Routing with
an Email Worker is free. Only `lib/newsletterEmail/resendInbound.ts` knows
about Resend.

## Setup (production)

1. Resend dashboard > Domains > Add domain `in.komorebi-reader.com`, then turn
   on **Receiving** on that domain. Sending isn't needed for it.
2. Namecheap > komorebi-reader.com > Advanced DNS > add the MX record Resend
   shows: host `in`, value like `inbound-smtp.<region>.amazonaws.com` (copy
   the exact value), lowest priority (e.g. 10). The root domain's MX
   (Namecheap email forwarding) stays as it is.
3. Wait until Resend shows the MX record as verified.
4. Resend dashboard > Webhooks > Add endpoint
   `https://komorebi-reader.com/api/newsletters/inbound`, event
   `email.received`. Copy its signing secret (`whsec_…`).
5. In the VPS `.env`:
   ```
   RESEND_WEBHOOK_SECRET=whsec_…
   NEWSLETTER_EMAIL_DOMAIN=in.komorebi-reader.com   # optional, this is the default
   ```
   `RESEND_API_KEY` is already set (it also reads received emails). It
   needs **Full access**: a "Sending access" key can send but not read the
   received emails, so newsletters never arrive. Then restart the frontend.
6. Test: copy your address from Add feed > Newsletter and send it an email
   from your own mailbox. A feed with your name should appear within a minute.

Without `RESEND_WEBHOOK_SECRET` the webhook answers 503. The address panel
still works, but nothing arrives.

## Code

- `frontend/src/lib/newsletterEmail/`: `address.ts` (addresses, word list in
  `words.ts`), `resendInbound.ts` (signature check, event parsing, fetching
  the email: the only Resend-specific file), `sanitize.ts`, `service.ts`
  (tables, storing, Miniflux subscription, Atom), `types.ts` (the normalized
  email).
- Routes: `app/api/newsletters/inbound` (webhook, no session),
  `app/api/newsletters/address` (session), `app/feeds/newsletter/[token]` (public, token is the secret).
- Tables (auth database, created on startup): `newsletter_address`,
  `newsletter_sender`, `newsletter_item`.
- Caddy passes `/api/*` and `/feeds/*` straight to the frontend; there is no
  middleware, so the webhook needs no exception. `robots.txt` already
  disallows `/feeds/`.

## Local development

`pnpm dev` serves the feeds at `http://host.docker.internal:3000/feeds/newsletter/…`
(`WEB_FEED_BASE_URL`), so Miniflux can read them. Resend can't reach
localhost, so to test the webhook use a tunnel (e.g. `cloudflared tunnel
--url http://localhost:3000`) and a second Resend webhook pointing at it,
with its own secret in `.env.local`.
