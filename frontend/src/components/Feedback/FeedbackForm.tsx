'use client';

import { useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { cn } from '@/lib/cn';
import { FEEDBACK_EMAIL, FEEDBACK_MAX, FEEDBACK_MIN, type FeedbackSource } from '@/lib/feedback';

type Variant = 'landing' | 'nav';

/*
 * Two looks for one form: the landing's light modal (48px fields, as in the
 * sign-in modal) and the app's nav panel (its field and button styles).
 */
const STYLES = {
  landing: {
    form: 'flex flex-col gap-5',
    group: 'flex flex-col gap-2',
    label: 'px-5 text-[13px]/[1.3] text-[#4b4f54]',
    field:
      'field-ring w-full appearance-none rounded-[24px] border bg-[rgb(255_255_255/0.5)] px-5 text-[16px] text-[#1f2124] placeholder:text-[rgb(31_33_36/0.4)] disabled:opacity-(--opacity-disabled)',
    fieldOk: 'border-[rgb(31_33_36/0.7)]',
    fieldBad: 'border-[1.5px] border-[#1f2124]',
    input: 'h-12',
    area: 'min-h-[132px] resize-none py-3 leading-[1.45]',
    hint: 'px-5 text-[13px]/[1.3] text-[#4b4f54]',
    hintBad: 'px-5 text-[13px]/[1.3] text-[#1f2124]',
    button:
      'mt-1 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#1f2124] text-[15px] text-[#fff] disabled:cursor-not-allowed disabled:opacity-80',
    error: 'px-1 text-[14px]/[1.4] text-[#1f2124]',
    done: 'text-[15px]/[1.45] text-[#4b4f54]',
  },
  nav: {
    form: 'flex flex-col gap-3 px-1 pb-1',
    group: 'flex flex-col gap-1',
    label: 'pl-3.5 text-small text-(--nav-fg-muted)',
    field:
      'field-ring w-full appearance-none rounded-(--nav-radius-item) border bg-(--nav-selected) px-3.5 text-body/[1.25] text-(--nav-fg) placeholder:text-(--nav-fg-muted) disabled:opacity-(--opacity-disabled)',
    fieldOk: 'border-transparent',
    fieldBad: 'border-(--nav-error)',
    input: 'h-10',
    area: 'min-h-[116px] resize-none py-2.5 leading-[1.4]',
    hint: 'px-3.5 text-small text-(--nav-fg-muted)',
    hintBad: 'px-3.5 text-small text-(--nav-error)',
    button:
      'flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[20px] bg-(--nav-fg) text-body/[1.25] font-medium text-(--nav-on-fg) disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
    error: 'px-3.5 text-small text-(--nav-error)',
    done: 'px-3.5 text-body/[1.3] text-(--nav-fg)',
  },
} as const;

/** A small arc that turns while the message sends (still with reduced motion). */
function Spinner() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true" className="motion-safe:animate-spin">
      <path stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M8 1.5a6.5 6.5 0 1 1-6.5 6.5" />
    </svg>
  );
}

/**
 * Feedback: an email to reply to and a message, both required. Sent by email
 * to the maker (POST /api/feedback); nothing is stored. In the landing's
 * footer (a modal) and in the app's Menu > Info.
 */
export function FeedbackForm({
  variant,
  source,
  defaultEmail = '',
  emailRef,
  onDone,
}: {
  variant: Variant;
  source: FeedbackSource;
  defaultEmail?: string;
  /** The email field, for the modal to focus. */
  emailRef?: RefObject<HTMLInputElement | null>;
  /** After sending: shows a Close button that calls this. */
  onDone?: () => void;
}) {
  const s = STYLES[variant];
  const [email, setEmail] = useState(defaultEmail);
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);

  // The message field grows with its text, up to a point, then scrolls.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight + 2, 320)}px`;
  }, [message]);

  useLayoutEffect(() => {
    if (sent) doneRef.current?.focus();
  }, [sent]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const address = email.trim();
    const text = message.trim();
    const badEmail = !address
      ? 'Enter your email address.'
      : !FEEDBACK_EMAIL.test(address)
        ? 'That doesn’t look like an email address.'
        : null;
    const badMessage = !text
      ? 'Write your message.'
      : text.length < FEEDBACK_MIN
        ? 'Write a little more.'
        : text.length > FEEDBACK_MAX
          ? `Keep it under ${FEEDBACK_MAX} characters.`
          : null;
    setEmailError(badEmail);
    setMessageError(badMessage);
    if (badEmail || badMessage) return;

    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, message: text, source, website }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? 'Your message didn’t send. Try again in a moment.');
        return;
      }
      setSent(true);
    } catch {
      setError('Your message didn’t send. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className={s.form}>
        <p ref={doneRef} tabIndex={-1} role="status" className={cn(s.done, 'outline-none')}>
          Thanks, message sent. You’ll hear back at {email.trim()}.
        </p>
        {onDone ? (
          <button type="button" onClick={onDone} className={s.button}>
            Close
          </button>
        ) : null}
      </div>
    );
  }

  const id = `feedback-${variant}`;
  return (
    <form className={s.form} onSubmit={handleSubmit} noValidate>
      <div className={s.group}>
        <label htmlFor={`${id}-email`} className={s.label}>
          Your email
        </label>
        <input
          ref={emailRef}
          id={`${id}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="you@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailError(null);
          }}
          disabled={pending}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? `${id}-email-error` : undefined}
          className={cn(s.field, s.input, emailError ? s.fieldBad : s.fieldOk)}
        />
        {emailError ? (
          <p id={`${id}-email-error`} role="alert" className={s.hintBad}>
            {emailError}
          </p>
        ) : null}
      </div>
      <div className={s.group}>
        <label htmlFor={`${id}-message`} className={s.label}>
          Message
        </label>
        <textarea
          ref={areaRef}
          id={`${id}-message`}
          rows={5}
          placeholder="An idea, a bug, a feed that won’t load…"
          value={message}
          maxLength={FEEDBACK_MAX + 500}
          onChange={(event) => {
            setMessage(event.target.value);
            setMessageError(null);
          }}
          disabled={pending}
          aria-invalid={messageError ? true : undefined}
          aria-describedby={`${id}-message-hint`}
          className={cn(s.field, s.area, messageError ? s.fieldBad : s.fieldOk)}
        />
        <p id={`${id}-message-hint`} role={messageError ? 'alert' : undefined} className={messageError ? s.hintBad : s.hint}>
          {messageError ?? 'We read every message and reply by email.'}
        </p>
      </div>
      {/* Honeypot: hidden from people and screen readers; bots fill it in. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        className="absolute -left-[9999px] h-px w-px opacity-0"
      />
      <button type="submit" disabled={pending} className={s.button}>
        {pending ? (
          <>
            <Spinner />
            Sending…
          </>
        ) : (
          'Send feedback'
        )}
      </button>
      {error ? (
        <p role="alert" className={s.error}>
          {error}
        </p>
      ) : null}
    </form>
  );
}
