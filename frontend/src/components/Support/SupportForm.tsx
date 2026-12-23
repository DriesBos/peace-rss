'use client';

import { useEffect, useRef, useState } from 'react';
import { navCopy } from '@/content/nav';
import { toast } from 'sonner';
import { fetchJson } from '@/app/_lib/fetchJson';
import { cn } from '@/lib/cn';
import { useHydrated } from '@/hooks/useHydrated';
import { SlidingPill, useSlidingPill } from '@/components/Nav/SlidingPill';
import { NotchDivider } from '@/components/Nav/navUi';
import {
  loadStripe,
  type StripeElements,
  type StripeExpressCheckout,
} from '@/lib/stripeJs';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import {
  detectSupportCurrency,
  formatSupport,
  isSupportCurrency,
  SUPPORT_CURRENCIES,
  SUPPORT_CURRENCY_ORDER,
  supportAmount,
  toStripeAmount,
  type SupportCurrency,
} from '@/lib/support';

type Choice = number | 'other';

/** A currency the visitor tapped, remembered per device (wins over detection). */
const CURRENCY_STORAGE_KEY = 'komorebi:support-currency';

/** The remembered pick, else the time zone's currency. Browser only. */
function initialCurrency(): SupportCurrency {
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (isSupportCurrency(saved)) return saved;
  } catch {
    // private mode
  }
  return detectSupportCurrency();
}

const optionClass = cn(
  'relative flex h-8 min-w-0 cursor-pointer items-center justify-center rounded-full px-1 text-small whitespace-nowrap',
  'transition-[color] duration-(--duration-fast)',
);

type Outcome = 'paid' | 'pending';

/**
 * One-time donation (Dec 23 2026, same flow as Kyō no Kyōto): pick ¥ € $
 * (detected from the time zone, the switch wins), one of three round amounts
 * or Other, then Apple Pay / Google Pay in place (Stripe Express Checkout) or
 * "Donate €10 →", which opens Stripe's hosted Checkout for cards and the rest. Used in Menu > Info > Donate (nav) and on /support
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
  // Euro on the server and first paint, then the remembered or detected one.
  const hydrated = useHydrated();
  const [picked, setPicked] = useState<SupportCurrency | null>(null);
  const currency = picked ?? (hydrated ? initialCurrency() : 'eur');
  // null = the currency's default amount
  const [chosen, setChoice] = useState<Choice | null>(null);
  const [other, setOther] = useState('');
  // undefined while loading; null when Stripe isn't configured.
  const [publishableKey, setPublishableKey] = useState<string | null | undefined>(undefined);
  const [wallets, setWallets] = useState<'loading' | 'ready' | 'none'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(initialOutcome);
  const [redirecting, setRedirecting] = useState(false);
  const thanks = outcome !== null;

  const walletRef = useRef<HTMLDivElement>(null);
  const elementsRef = useRef<StripeElements | null>(null);
  const otherRef = useRef<HTMLInputElement>(null);
  const rules = SUPPORT_CURRENCIES[currency];
  const choice = chosen ?? rules.default;
  const amount = choice === 'other' ? supportAmount(other, currency) : choice;
  const amountRef = useRef<number | null>(amount);
  const currencyRef = useRef<SupportCurrency>(currency);
  const rangeError = navCopy.supportForm.chooseAmount(
    formatSupport(rules.min, currency),
    formatSupport(rules.max, currency),
  );
  const { groupRef, box } = useSlidingPill<HTMLDivElement>(String(choice));
  const { groupRef: currencyGroupRef, box: currencyBox } =
    useSlidingPill<HTMLDivElement>(currency);

  const pickCurrency = (next: SupportCurrency) => {
    setPicked(next);
    // Round amounts differ per currency, so start again from its default.
    setChoice(null);
    setOther('');
    setError(null);
  };

  // Keep the wallet sheet's amount and currency in step with the choice.
  useEffect(() => {
    amountRef.current = amount;
    currencyRef.current = currency;
    if (amount) elementsRef.current?.update({ amount: toStripeAmount(amount, currency), currency });
  }, [amount, currency]);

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
          amount: toStripeAmount(
            amountRef.current ?? SUPPORT_CURRENCIES[currencyRef.current].default,
            currencyRef.current,
          ),
          currency: currencyRef.current,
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
            const amount = amountRef.current;
            const currency = currencyRef.current;
            if (!amount) {
              event.paymentFailed?.({ reason: 'fail' });
              setError(navCopy.supportForm.chooseAmountFirst);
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
                body: JSON.stringify({ amount, currency, method: 'wallet' }),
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

  const donateOnStripe = async () => {
    if (!amount) {
      setError(rangeError);
      otherRef.current?.focus({ preventScroll: true });
      return;
    }
    setError(null);
    setRedirecting(true);
    try {
      const { url } = await fetchJson<{ url: string }>('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount,
          currency,
          method: 'checkout',
          path: window.location.pathname,
        }),
      });
      window.location.assign(url);
    } catch (err) {
      setRedirecting(false);
      setError(err instanceof Error ? err.message : navCopy.support.paymentFailed);
    }
  };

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

  const amountLabel = amount ? formatSupport(amount, currency) : null;
  const groupClass = cn('relative grid gap-1 rounded-full p-1', variant !== 'nav' && 'bg-(--nav-tab)');

  return (
    <div className={root}>
      <div
        ref={currencyGroupRef}
        role="group"
        aria-label={navCopy.supportForm.currency}
        className={cn(groupClass, 'grid-cols-3')}
      >
        <SlidingPill box={currencyBox} />
        {SUPPORT_CURRENCY_ORDER.map((option) => {
          const active = option === currency;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              aria-label={option.toUpperCase()}
              data-pill-active={active || undefined}
              onClick={() => {
                try {
                  window.localStorage.setItem(CURRENCY_STORAGE_KEY, option);
                } catch {
                  // private mode
                }
                if (!active) pickCurrency(option);
              }}
              className={cn(
                optionClass,
                active ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted) hover:text-(--nav-fg)',
              )}
            >
              {SUPPORT_CURRENCIES[option].symbol}
            </button>
          );
        })}
      </div>

      {/* In the menu, the intro sits behind the panel title's help mark. */}
      <div
        ref={groupRef}
        role="group"
        aria-label={navCopy.supportForm.amount}
        // In the menu, no track fill: the sliding pill is the one layer-3 surface.
        className={cn(groupClass, 'grid-cols-4')}
      >
        <SlidingPill box={box} />
        {[...rules.presets, 'other' as const].map((option) => {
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
                if (option === 'other') window.setTimeout(() => otherRef.current?.focus(), 0);
              }}
              className={cn(
                optionClass,
                active ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted) hover:text-(--nav-fg)',
              )}
            >
              {option === 'other' ? navCopy.supportForm.other : formatSupport(option, currency)}
            </button>
          );
        })}
      </div>

      {choice === 'other' ? (
        <label className="field-ring flex h-10 items-center gap-2 rounded-(--nav-radius-item) bg-(--nav-selected) px-3.5 text-body/[1.25]">
          <span className="text-(--nav-fg-muted)">{rules.symbol}</span>
          <input
            ref={otherRef}
            inputMode={rules.minor > 1 ? 'decimal' : 'numeric'}
            value={other}
            onChange={(event) => {
              setOther(event.target.value);
              setError(null);
            }}
            placeholder={currency === 'jpy' ? '2,000' : '15'}
            aria-label={navCopy.supportForm.amountIn(
              currency.toUpperCase(),
              formatSupport(rules.min, currency),
              formatSupport(rules.max, currency),
            )}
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
              !amount && 'pointer-events-none opacity-(--opacity-disabled)',
            )}
          />
          {/* Stripe's own page: cards, Apple Pay, Google Pay and the rest. */}
          <button
            type="button"
            disabled={redirecting || publishableKey === undefined}
            onClick={donateOnStripe}
            className={cn(
              'flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-full px-4 text-body/[1.25]',
              'bg-(--nav-selected) text-(--nav-fg) transition-opacity duration-(--duration-fast)',
              'disabled:cursor-default disabled:opacity-(--opacity-disabled)',
              !amount && 'opacity-(--opacity-disabled)',
            )}
          >
            <span>
              {redirecting
                ? navCopy.support.openingStripe
                : navCopy.support.donateOnStripe(amountLabel)}
            </span>
            <span aria-hidden="true" className="size-4 shrink-0 [&_svg]:size-4">
              <IconArrowShortRight />
            </span>
          </button>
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
