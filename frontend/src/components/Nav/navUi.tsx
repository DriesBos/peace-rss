'use client';

import { useEffect, useRef, useState } from 'react';
import { navCopy } from '@/content/nav';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconArrowShortLeft } from '@/components/icons/IconArrowShortLeft';
import { IconEdit } from '@/components/icons/IconEdit';
import { IconMoreVertical } from '@/components/icons/IconMoreVertical';
import { IconArrowShortRight } from '@/components/icons/IconArrowShortRight';
import { SlidingPill, useSlidingPill } from './SlidingPill';
import { HelpIcon } from '@/components/HelpIcon/HelpIcon';

/*
 * Building blocks of the floating nav (Figma: "Nav system" page).
 * Grid: 40px module, 4px gutter, 4px padding; rows are 48px high.
 * Colours come from the --nav-* tokens in styles/app.css.
 */

/** Frosted surface clipped to an SVG path. Sits behind the content it frames. */
export function GlassShape({
  d,
  width,
  height,
  className,
  style,
}: {
  d: string;
  width: number;
  height: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  if (!d || width <= 0 || height <= 0) return null;
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute bg-(--nav-glass) backdrop-blur-(--nav-blur)',
        className,
      )}
      style={{ width, height, clipPath: `path('${d}')`, ...style }}
    />
  );
}

/** Text pill inside a nav row: 40 high, radius 20. */
export const pillClass = cn(
  'relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-[20px] px-3.5',
  'text-body/[1.25] text-(--nav-fg) transition-[background-color,opacity] duration-(--duration-fast)',
  'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
);

/** Round 40px icon button. */
export const iconButtonClass = cn(
  'relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-(--nav-fg)',
  'transition-[background-color,opacity] duration-(--duration-fast) disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
);

/** Count raised top-right of a label, like the app's LabelWithCount. */
export function LabelCount({
  label,
  count,
  className,
  countClassName,
}: {
  label: ReactNode;
  count?: ReactNode;
  className?: string;
  countClassName?: string;
}) {
  return (
    <span className={cn('flex min-w-0 items-start gap-px', className)}>
      <span className="truncate">{label}</span>
      {count !== undefined && count !== null && count !== '' ? (
        <span
          data-count
          className={cn('-mt-0.5 shrink-0 text-micro text-(--nav-fg-muted)', countClassName)}
        >
          {count}
        </span>
      ) : null}
    </span>
  );
}

/** A row in a menu panel: optional lead button, label (+count), optional action. */
export function NavRow({
  label,
  count,
  selected,
  muted,
  indent,
  lead,
  action,
  onClick,
  disabled,
  ariaPressed,
  title,
}: {
  label: ReactNode;
  count?: ReactNode;
  selected?: boolean;
  muted?: boolean;
  indent?: boolean;
  lead?: ReactNode;
  action?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  ariaPressed?: boolean;
  title?: string;
}) {
  return (
    <div
      className={cn(
        'flex h-10 shrink-0 items-center rounded-(--nav-radius-item) border border-transparent',
        // The ⋮ pill is see-through glass: hide the row's other actions
        // (chevron, marks) while it is open so they don't show through it.
        '[&>:not([data-row-label],[data-row-more])]:transition-opacity [&>:not([data-row-label],[data-row-more])]:duration-150',
        '[&:has([data-row-more-open])>:not([data-row-label],[data-row-more])]:pointer-events-none [&:has([data-row-more-open])>:not([data-row-label],[data-row-more])]:opacity-0',
        // Active = one surface layer up, not an outline.
        selected && 'bg-(--nav-selected)',
        indent ? 'pl-4' : lead ? 'pl-1' : 'pl-0',
      )}
    >
      {lead}
      <button
        type="button"
        data-row-label
        className={cn(
          'flex h-full min-w-0 flex-1 cursor-pointer items-center px-2.5 text-left text-body/[1.25]',
          'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
          selected || !muted ? 'text-(--nav-fg)' : 'text-(--nav-fg-muted)',
        )}
        onClick={onClick}
        disabled={disabled || !onClick}
        aria-pressed={ariaPressed}
        title={title}
      >
        <LabelCount label={label} count={count} />
      </button>
      {action}
    </div>
  );
}

/** Small round button used inside rows (edit, expand, add, remove). */
export function RowIconButton({
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(iconButtonClass, 'size-9 text-(--nav-fg)', className)}
      {...props}
    >
      <IconWrapper>{children}</IconWrapper>
    </button>
  );
}

/**
 * Row "more" button (vertical dots). Opens a small pill to its left, in the
 * row itself (so the panel's scroll never clips it), with "Edit" spelled
 * out next to its icon. Closes on a tap outside or Escape.
 */
export function RowMoreMenu({ label, onEdit }: { label: string; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    // Capture, so Escape closes this pill and not the whole menu.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={ref} data-row-more data-row-more-open={open || undefined} className="relative shrink-0">
      <RowIconButton
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={navCopy.menu.moreFor(label)}
      >
        <IconMoreVertical />
      </RowIconButton>
      <div
        role="menu"
        inert={!open}
        className={cn(
          'absolute top-1/2 right-full z-10 mr-1 flex origin-right -translate-y-1/2 items-center',
          'rounded-full border border-(--nav-hairline) bg-(--nav-tab) p-0.5',
          'transition-[opacity,scale] duration-150 ease-out motion-reduce:transition-none',
          open ? 'scale-100 opacity-100' : 'pointer-events-none scale-95 opacity-0',
        )}
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setOpen(false);
            onEdit();
          }}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-full px-3 text-body/[1.25] whitespace-nowrap text-(--nav-fg)"
        >
          <IconWrapper as="span">
            <IconEdit />
          </IconWrapper>
          {navCopy.menu.edit}
        </button>
      </div>
    </div>
  );
}

/**
 * Settings row with a short choice switched in place: label on the left,
 * the options as small pills on the right. Tapping the label cycles to the
 * next option; tapping an option picks it.
 */
export function NavToggleRow<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: ReactNode;
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const index = options.findIndex((option) => option.value === value);
  const next = options[(index + 1) % options.length];
  const { groupRef: pillGroupRef, box: pillBox } = useSlidingPill<HTMLDivElement>(value);
  return (
    <div
      ref={pillGroupRef}
      role="group"
      className="relative flex h-10 shrink-0 items-center gap-1 rounded-(--nav-radius-item) pr-1"
    >
      <SlidingPill box={pillBox} />
      <button
        type="button"
        onClick={() => next && onChange(next.value)}
        disabled={disabled}
        className={cn(
          'flex h-full min-w-0 flex-1 cursor-pointer items-center px-2.5 text-left text-body/[1.25] text-(--nav-fg)',
          'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        )}
      >
        <span className="truncate">{label}</span>
      </button>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            disabled={disabled}
            aria-pressed={active}
            data-pill-active={active || undefined}
            className={cn(
              'relative flex h-8 shrink-0 cursor-pointer items-center rounded-full px-2.5 text-small whitespace-nowrap',
              'transition-[color] duration-(--duration-fast)',
              'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
              active
                ? 'text-(--nav-fg)'
                : 'text-(--nav-fg-muted) hover:text-(--nav-fg)',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Settings row with one-shot actions as small pills on the right (e.g. Backup: Import · Export). */
export function NavActionsRow({
  label,
  help,
  actions,
}: {
  label: ReactNode;
  /** A help mark after the label. */
  help?: { label: string; text: string };
  actions: readonly {
    key: string;
    label: ReactNode;
    onClick: () => void;
    disabled?: boolean;
  }[];
}) {
  return (
    <div
      role="group"
      className="flex h-10 shrink-0 items-center gap-1 rounded-(--nav-radius-item) pr-1"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5">
        <span className="truncate text-body/[1.25] text-(--nav-fg)">{label}</span>
        {help ? <HelpIcon tone="nav" label={help.label} text={help.text} /> : null}
      </div>
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          onClick={action.onClick}
          disabled={action.disabled}
          className={cn(
            'flex h-8 shrink-0 cursor-pointer items-center rounded-full px-2.5 text-small whitespace-nowrap text-(--nav-fg)',
            'transition-[background-color,opacity] duration-(--duration-fast) hover:bg-(--nav-selected)',
            'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
          )}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

/** Row that opens a pushed panel or a page: label, value, → */
export function NavLinkRow({
  label,
  value,
  onClick,
  disabled,
}: {
  label: ReactNode;
  value?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-10 w-full shrink-0 cursor-pointer items-center gap-2 rounded-(--nav-radius-item) pr-3 pl-2.5 text-left',
        'text-body/[1.25] text-(--nav-fg) disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
      )}
    >
      <LabelCount label={label} count={value} className="flex-1" />
      <IconWrapper>
        <IconArrowShortRight />
      </IconWrapper>
    </button>
  );
}

/** Top of a pushed panel: ← and a title. */
export function PanelHeader({
  title,
  onBack,
}: {
  title: ReactNode;
  onBack: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onBack}
      // NavMenu's Escape steps back through this button.
      data-nav-back=""
      className="flex h-10 w-full shrink-0 cursor-pointer items-center gap-2 px-2.5 text-left text-body/[1.25] text-(--nav-fg)"
      aria-label={navCopy.menu.back}
    >
      <IconWrapper>
        <IconArrowShortLeft />
      </IconWrapper>
      <span className="truncate">{title}</span>
    </button>
  );
}

/**
 * Tag chip: just the word when off, one surface layer up when on. `surface`
 * says what it sits on: nav panels (the default) or the in-flow cards.
 */
export function Chip({
  label,
  on,
  onClick,
  disabled,
  trailing,
  className,
  surface = 'nav',
  ariaLabel,
}: {
  label: ReactNode;
  on?: boolean;
  /** An action chip (e.g. remove a filter): names the action, no pressed state. */
  ariaLabel?: string;
  surface?: 'nav' | 'card';
  onClick?: () => void;
  disabled?: boolean;
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={ariaLabel ? undefined : on}
      aria-label={ariaLabel}
      className={cn(
        'flex h-8 max-w-full min-w-0 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-3 text-body/[1.25] text-current',
        'border-transparent',
        on && (surface === 'card' ? 'bg-(--card-fill)' : 'bg-(--nav-selected)'),
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        className,
      )}
    >
      {/* Long labels end in an ellipsis; the trailing icon always shows. */}
      <span className="min-w-0 truncate">{label}</span>
      {trailing ? <span className="flex shrink-0">{trailing}</span> : null}
    </button>
  );
}

/** Text input inside a panel. Focus rings the whole field (field-ring). */
export function NavField({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled,
  autoFocus,
  type = 'text',
  inputMode,
  help,
}: {
  id: string;
  label: string;
  /** A help mark after the label: what the field takes, with examples. */
  help?: { label: string; text: string };
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  type?: string;
  /** `url`: URL keyboard without the browser's own URL check (which rejects
   * "www.example.com"); we clean and complete the address ourselves. */
  inputMode?: 'url' | 'email' | 'text';
}) {
  const isAddress = inputMode === 'url' || inputMode === 'email';
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex items-center gap-1.5 pl-3.5">
        <label htmlFor={id} className="text-small text-(--nav-fg-muted)">
          {label}
        </label>
        {help ? <HelpIcon tone="nav" label={help.label} text={help.text} /> : null}
      </div>
      <label
        htmlFor={id}
        className={cn(
          'field-ring flex h-10 w-full items-center rounded-(--nav-radius-item) border border-transparent bg-(--nav-selected) px-3.5',
          disabled && 'opacity-(--opacity-disabled)',
        )}
      >
        <input
          id={id}
          type={type}
          inputMode={inputMode}
          autoCapitalize={isAddress ? 'none' : undefined}
          autoCorrect={isAddress ? 'off' : undefined}
          spellCheck={isAddress ? false : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          className="h-full w-full min-w-0 bg-transparent text-body/[1.25] text-(--nav-fg) placeholder:text-(--nav-fg-muted)"
        />
      </label>
    </div>
  );
}

/** The one committing action of a panel (Add, Save): solid ink pill, label only. */
export function PrimaryButton({
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn(
        'flex h-10 min-w-[84px] shrink-0 cursor-pointer items-center justify-center rounded-[20px] bg-(--nav-fg) px-3.5',
        'text-body/[1.25] font-medium text-(--nav-on-fg)',
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** Quiet text action next to a primary button (Delete feed, Clear all). */
export function QuietButton({
  children,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'flex h-10 shrink-0 cursor-pointer items-center px-3.5 text-body/[1.25] text-(--nav-fg-muted)',
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Note({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  /** `error`: an action failed. Muted red (`--nav-error`), announced. */
  tone?: 'muted' | 'error';
}) {
  if (tone === 'error') {
    return (
      <p role="alert" className="px-3.5 text-small text-(--nav-error)">
        {children}
      </p>
    );
  }
  return (
    <p className="px-3.5 text-small text-(--nav-fg-muted)">{children}</p>
  );
}

/* Icons that only the nav uses. */

export function IconCog() {
  // Outlined cog (after Lucide "settings", ISC licence). The viewBox is
  // cropped to the glyph plus half the stroke, so the cog fills the 16px icon
  // box in height (about 14.5 x 16, centred). strokeWidth 1.331 = viewBox
  // height / 16, so the stroke renders at 1px.
  return (
    <svg
      viewBox="2.378 1.352 19.244 21.295"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.331}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * Theme button icon: one glyph per theme option, drawn in the 16px box with a
 * 1px stroke like the cog and the ×. System keeps the half-filled circle;
 * Night is the Dark moon (same size, so only a star appears) with a star
 * like the saved-articles icon, tucked into the moon's curve.
 */
export function IconTheme({ theme = 'system' }: { theme?: string }) {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  if (theme === 'light') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden>
        <circle cx="8" cy="8" r="3.5" {...stroke} />
        <path
          {...stroke}
          d="M8 .5v2M8 13.5v2M.5 8h2M13.5 8h2M2.697 2.697l1.414 1.414M11.889 11.889l1.414 1.414M13.303 2.697l-1.414 1.414M4.111 11.889l-1.414 1.414"
        />
      </svg>
    );
  }
  if (theme === 'dark') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden>
        <path {...stroke} d="M8 .5a5 5 0 0 0 7.5 7.5A7.5 7.5 0 1 1 8 .5Z" />
      </svg>
    );
  }
  if (theme === 'night') {
    return (
      <svg viewBox="0 0 16 16" fill="none" aria-hidden>
        <path {...stroke} d="M8 .5a5 5 0 0 0 7.5 7.5A7.5 7.5 0 1 1 8 .5Z" />
        <path
          {...stroke}
          d="M10 3.5h5M12.5 1v5M10.732 1.732l3.536 3.536M14.268 1.732l-3.536 3.536"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden>
      {/* r 7.5 + 1px stroke fills the 16px box, like the × and the cog. */}
      <circle cx="8" cy="8" r="7.5" stroke="currentColor" />
      <path fill="currentColor" d="M8 .5a7.5 7.5 0 0 1 0 15z" />
    </svg>
  );
}

/**
 * Menu icon: two lines that turn into a close (×) with a CSS transition.
 * The dock and the open menu are separate elements, so the icon starts in
 * the other state on mount and animates to `open` on the next frame.
 */
export function MenuToggleIcon({ open }: { open: boolean }) {
  const [shown, setShown] = useState(!open);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(open));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const line =
    'absolute top-1/2 left-0 h-px w-full -mt-[0.5px] origin-center bg-current transition-transform duration-300 ease-[cubic-bezier(0.65,0,0.35,1)] motion-reduce:transition-none';
  return (
    <span aria-hidden className="relative block size-full">
      <span
        className={line}
        style={{
          transform: shown
            ? 'rotate(45deg) scaleX(1.24)'
            : 'translateY(-2.5px)',
        }}
      />
      <span
        className={line}
        style={{
          transform: shown
            ? 'rotate(-45deg) scaleX(1.24)'
            : 'translateY(2.5px)',
        }}
      />
    </span>
  );
}

/** Thin hairline between a panel list's groups (same line as Organize's section heading). */
export function GroupDivider() {
  return <div aria-hidden className="mx-2.5 my-1 shrink-0 border-t border-(--nav-hairline)" />;
}
