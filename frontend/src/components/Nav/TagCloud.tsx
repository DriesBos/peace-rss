'use client';

import type { CSSProperties, ReactNode, Ref } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import { NavField, Note, PrimaryButton, SecondaryButton } from './navUi';

/**
 * A tag's name with a muted "#" in front, so it reads as a tag anywhere.
 * The "#" is hidden from screen readers: they read only the name.
 */
export function TagName({ title }: { title: string }) {
  return (
    <>
      <span aria-hidden="true" className="opacity-50">
        #
      </span>
      {title}
    </>
  );
}

/**
 * The tag cloud: every tag of one thing (an article, a feed, the active
 * filters) together in one tinted section, with its add button inside.
 * One line is 40px (32px chips + 4px padding), like a nav item. On the
 * grey footer and filter cards the tint stacks to a slightly deeper grey.
 */
export function TagCloud({
  children,
  label,
  className,
  style,
  ref,
  inert,
  bare = false,
}: {
  children: ReactNode;
  /** Inside a TagCloudSection: the section is the tint, the chips sit bare. */
  bare?: boolean;
  /** Accessible name of the group, e.g. "Tags" or "Choose tags". */
  label?: string;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
  inert?: boolean;
}) {
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label ?? navCopy.tagCloud.label}
      inert={inert}
      style={style}
      className={cn(
        'flex min-w-0 flex-wrap items-center text-current',
        bare ? 'gap-1.5' : 'gap-1 rounded-[20px] bg-(--card-fill) p-1',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A cloud's own buttons ("Add", "Edit", "Done", "Clear"): a row of
 * their own under the chips, at the end. Each button is a reveal item of its
 * own (`data-reveal-children`, see coverReveal.ts), not the full-width row.
 */
export function TagCloudActions({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div data-reveal-children className={cn('flex basis-full items-center justify-end', className)}>
      {children}
    </div>
  );
}

/** An underlined text button in a cloud ("Edit", "Done"): same height as a chip. */
export function TagTextButton({
  label,
  onClick,
  disabled,
  className,
  ariaLabel,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        'flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3 text-body/[1.25] text-current underline underline-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        className,
      )}
    >
      {label}
    </button>
  );
}

/** "Done" closing a cloud's adding mode. */
export function TagDoneButton({ onClick }: { onClick: () => void }) {
  return <TagTextButton label={navCopy.tagCloud.done} onClick={onClick} />;
}

/**
 * The cloud as a menu section (Add feed, Edit feed): the tinted block holds
 * a small heading (+ optional Clear and New tag), an optional hint, and the
 * chips or the inline "New tag" form, so adding a tag never leaves the cloud.
 */
export function TagCloudSection({
  heading,
  onClear,
  clearDisabled,
  onNewTag,
  newTagDisabled,
  newTagClassName,
  hint,
  children,
}: {
  heading: string;
  /** Shown as "Clear" at the right of the heading when set. */
  onClear?: () => void;
  clearDisabled?: boolean;
  /** Shown as "New tag" right of "Clear" when set. */
  onNewTag?: () => void;
  newTagDisabled?: boolean;
  /** Extra classes for "New tag" (the first-tag guide pulse). */
  newTagClassName?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  const headerButton =
    'cursor-pointer rounded-full px-2 text-small text-(--nav-fg) underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)';
  return (
    <div className="nav-section flex flex-col gap-2 rounded-(--nav-radius-item) px-1 pt-2.5 pb-1.5">
      <div className="flex items-baseline gap-2 pr-1 pl-2.5">
        <span className="flex-1 text-small text-(--nav-fg-muted)">{heading}</span>
        {onClear ? (
          <button
            type="button"
            onClick={onClear}
            disabled={clearDisabled}
            className={headerButton}
          >
            {navCopy.tagCloud.clear}
          </button>
        ) : null}
        {onNewTag ? (
          <button
            type="button"
            onClick={onNewTag}
            disabled={newTagDisabled}
            className={cn(headerButton, newTagClassName)}
          >
            {navCopy.tagCloud.newTag}
          </button>
        ) : null}
      </div>
      {hint ? (
        <span className="-mt-1 pl-2.5 text-small text-(--nav-fg-muted)">{hint}</span>
      ) : null}
      {children}
    </div>
  );
}

/** State and action for naming a new tag (from useFeedManagement). */
export type NewTagFlow = {
  title: string;
  setTitle: (value: string) => void;
  loading: boolean;
  error: string | null;
  add: (event?: { preventDefault(): void }) => Promise<boolean>;
};

/**
 * Naming a new tag inside a cloud section: field, then Cancel / Create tag.
 * Not a <form>, so it can sit inside another form (Edit feed): Enter in the
 * field adds the tag instead of submitting the outer form.
 */
export function NewTagForm({
  id,
  flow,
  onClose,
}: {
  id: string;
  flow: NewTagFlow;
  onClose: () => void;
}) {
  const copy = navCopy.tagCloud;
  const submit = async () => {
    if (flow.loading || !flow.title.trim()) return;
    const ok = await flow.add();
    if (ok) {
      toast.success(readerCopy.toasts.tagCreated);
      onClose();
    }
  };
  return (
    <div
      className="flex flex-col gap-2"
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
        event.preventDefault();
        void submit();
      }}
    >
      <NavField
        id={id}
        label={copy.newTag}
        value={flow.title}
        onChange={flow.setTitle}
        placeholder={copy.tagName}
        disabled={flow.loading}
        autoFocus
      />
      {flow.error ? <Note tone="error">{flow.error}</Note> : null}
      <div className="flex items-center justify-end gap-2">
        <SecondaryButton onClick={onClose}>{copy.cancel}</SecondaryButton>
        <PrimaryButton
          type="button"
          onClick={() => void submit()}
          disabled={flow.loading || !flow.title.trim()}
        >
          {flow.loading ? copy.creating : copy.createTag}
        </PrimaryButton>
      </div>
    </div>
  );
}
