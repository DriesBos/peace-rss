'use client';

import { useEffect, useRef, useState } from 'react';
import { navCopy } from '@/content/nav';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import { cn } from '@/lib/cn';
import { SlidingPill, useSlidingPill } from '@/components/Nav/SlidingPill';
import { NotchDivider } from '@/components/Nav/navUi';
import {
  loadStripe,
  type StripeElements,
  type StripeExpressCheckout,
} from '@/lib/stripeJs';
import {
  formatEuros,
  SUPPORT_CURRENCY,
  SUPPORT_DEFAULT,
  SUPPORT_MAX,
  SUPPORT_MIN,
  SUPPORT_PRESETS,
  supportCents,
} from '@/lib/support';

type Choice = (typeof SUPPORT_PRESETS)[number] | 'other';

const optionClass = cn(
  'relative flex h-8 min-w-0 cursor-pointer items-center justify-center rounded-full px-1 text-small whitespace-nowrap',
  'transition-[color] duration-(--duration-fast)',
);

type Outcome = 'paid' | 'pending';

/**
 * One-time support: pick €3/€5/€10/€25 or Other, then one tap on Apple Pay or
 * Google Pay (Stripe Express Checkout). Nothing else: without a wallet the
 * form says so. Used in Menu > Info > Donate (nav) and on /support
 * (page), which passes the outcome when a redirect brings the visitor back.
 */
export function SupportForm({
  variant,
  initialOutcome = null,
}: {
  /** landing: in the landing's light Tip modal, whatever the app theme. */
  variant: 'nav' | 'page' | 'landing';
  initialOutcome?: Outcome | null;
}) {
  const [choice, setChoice] = useState<Choice>(SUPPORT_DEFAULT);
  const [other, setOther] = useState('');
  // undefined while loading; null when Stripe isn't configured.
  const [publishableKey, setPublishableKey] = useState<string | null | undefined>(undefined);
  const [wallets, setWallets] = useState<'loading' | 'ready' | 'none'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(initialOutcome);
  const thanks = outcome !== null;

  const walletRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const centsRef = useRef<number | null>(SUPPORT_DEFAULT * 100);

  const cents = choice === 'other' ? supportCents(other) : choice * 100;
  const { groupRef, box } = useSlidingPill<HTMLDivElement>(String(choice));

  // Keep the wallet sheet's amount in step with the choice.
  useEffect(() => {
    centsRef.current = cents;
    if (cents) elementsRef.current?.update({ amount: cents });
  }, [cents]);

  useEffect(() => {
    let cancelled = false;
    fetchJson<{ publishableKey: string | null }>('/api/support')
      .then((data) => !cancelled && setPublishableKey(data.publishableKey))
      .catch(() => !cancelled && setPublishableKey(null));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!publishableKey || thanks) return;
    let cancelled = false;
    let express: StripeExpressCheckout | null = null;

    loadStripe(publishableKey)
      .then((stripe) => {
        const target = walletRef.current;
        if (cancelled || !target) return;
        const dark = variant !== 'landing' && document.documentElement.dataset.theme !== 'light';
        const elements = stripe.elements({
          mode: 'payment',
          amount: centsRef.current ?? SUPPORT_DEFAULT * 100,
          currency: SUPPORT_CURRENCY,
          // Must match the PaymentIntent the server creates. Stripe.js Endive
          // throws on the old `paymentMethodTypes`, so no wallet ever showed.
          allowedPaymentMethodTypes: ['card'],
        });
        elementsRef.current = elements;
        express = elements.create('expressCheckout', {
          emailRequired: true,
          buttonHeight: 44,
          buttonType: { applePay: 'support', googlePay: 'plain' },
          buttonTheme: {
            applePay: dark ? 'white' : 'black',
            googlePay: dark ? 'white' : 'black',
          },
          // maxRows 0 (no limit): Endive only allows overflow 'never' with it.
          layout: { maxColumns: 1, maxRows: 0, overflow: 'never' },
          paymentMethods: {
            applePay: 'auto',
            googlePay: 'auto',
            link: 'never',
            paypal: 'never',
            amazonPay: 'never',
            klarna: 'never',
          },
        });
        express.on('ready', (event) => {
          const any = Object.values(event.availablePaymentMethods ?? {}).some(Boolean);
          setWallets(any ? 'ready' : 'none');
        });
        express.on('confirm', (event) => {
          void (async () => {
            const amount = centsRef.current;
            if (!amount) {
              event.paymentFailed?.({ reason: 'fail' });
              setError(navCopy.supportForm.chooseAmount(SUPPORT_MIN, SUPPORT_MAX));
              return;
            }
            setError(null);
            const { error: submitError } = await elements.submit();
            if (submitError) {
              event.paymentFailed?.({ reason: 'fail' });
              setError(submitError.message ?? navCopy.support.paymentFailed);
              return;
            }
            try {
              const { clientSecret } = await fetchJson<{ clientSecret: string }>('/api/support', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ amount: amount / 100 }),
              });
              const { error: payError } = await stripe.confirmPayment({
                elements,
                clientSecret,
                // Only for methods that redirect; /support reads redirect_status.
                confirmParams: { return_url: `${window.location.origin}/support` },
                redirect: 'if_required',
              });
              if (payError) {
                setError(payError.message ?? navCopy.support.paymentFailed);
                return;
              }
              setOutcome('paid');
              toast.success(
                variant === 'landing' ? navCopy.support.thanksToastLanding : navCopy.support.thanksToast,
              );
            } catch (err) {
              event.paymentFailed?.({ reason: 'fail' });
              setError(err instanceof Error ? err.message : navCopy.support.paymentFailed);
            }
          })();
        });
        express.mount(target);
      })
      .catch(() => !cancelled && setWallets('none'));

    return () => {
      cancelled = true;
      express?.destroy();
      elementsRef.current = null;
    };
  }, [publishableKey, thanks, variant]);

  const root = cn('flex flex-col gap-3 text-(--nav-fg)', variant === 'nav' && 'nav-type px-1 pb-1');

  if (outcome) {
    return (
      <div className={root} role="status">
        <p className="px-2.5 text-body/[1.25]">{navCopy.support.thanks}</p>
        <p className="px-2.5 text-small text-(--nav-fg-muted)">
          {outcome === 'pending'
            ? navCopy.support.processing
            : variant === 'landing'
              ? navCopy.support.keepsFreeLanding
              : navCopy.support.keepsFree}
        </p>
      </div>
    );
  }

  const amountLabel = cents ? formatEuros(cents) : null;

  return (
    <div className={root}>
      {/* In the menu, the intro sits behind the panel title's help mark. */}
      <div
        ref={groupRef}
        role="group"
        aria-label={navCopy.supportForm.amount}
        // In the menu, no track fill: the sliding pill is the one layer-3 surface.
        className={cn(
          'relative grid grid-cols-5 gap-1 rounded-full p-1',
          variant !== 'nav' && 'bg-(--nav-tab)',
        )}
      >
        <SlidingPill box={box} />
        {[...SUPPORT_PRESETS, 'other' as const].map((option) => {
          const active = option === choice;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              data-pill-active={active || undefined}
              onClick={() => {
                setChoice(option);
                setError(null);
              }}
              className={cn(
                optionClass,
                active ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted) hover:text-(--nav-fg)',
              )}
            >
              {option === 'other' ? navCopy.supportForm.other : `€${option}`}
            </button>
          );
        })}
      </div>

      {choice === 'other' ? (
        <label className="field-ring flex h-10 items-center gap-2 rounded-(--nav-radius-item) bg-(--nav-selected) px-3.5 text-body/[1.25]">
          <span className="text-(--nav-fg-muted)">€</span>
          <input
            inputMode="decimal"
            value={other}
            onChange={(event) => setOther(event.target.value)}
            placeholder="15"
            aria-label={navCopy.supportForm.amountInEuro(SUPPORT_MIN, SUPPORT_MAX)}
            className="min-w-0 flex-1 bg-transparent text-(--nav-fg) placeholder:text-(--nav-fg-muted)"
          />
        </label>
      ) : null}

      {/* Amount above, payment below. */}
      {variant === 'nav' ? <NotchDivider className="-mx-1" /> : null}

      {publishableKey === null ? (
        <p className="px-2.5 text-small text-(--nav-fg-muted)">
          {variant === 'landing' ? navCopy.support.notSetUpLanding : navCopy.support.notSetUp}
        </p>
      ) : (
        <>
          <div
            ref={walletRef}
            aria-busy={wallets === 'loading'}
            className={cn(
              'min-h-11 transition-opacity duration-(--duration-fast)',
              wallets === 'none' && 'hidden',
              !cents && 'pointer-events-none opacity-(--opacity-disabled)',
            )}
          />
          {wallets === 'none' ? (
            <p className="px-2.5 text-small text-(--nav-fg-muted)">
              {navCopy.support.noWallet}
            </p>
          ) : (
            <p className="px-2.5 text-small text-(--nav-fg-muted)">
              {amountLabel ? navCopy.support.oneTime(amountLabel) : navCopy.support.enterAmount}
            </p>
          )}
        </>
      )}

      {error ? (
        <p role="alert" className="px-2.5 text-small text-(--nav-fg)">
          {error}
        </p>
      ) : null}
    </div>
  );
}
