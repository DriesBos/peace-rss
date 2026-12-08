'use client';

import type { CSSProperties, ReactNode, Ref } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { IconPlus } from '@/components/icons/IconPlus';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import { NavField, Note, PrimaryButton, QuietButton } from './navUi';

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

/** "+ Add tag" / "+ New tag" inside a cloud: same height as a tag chip. */
export function TagAddButton({
  label,
  onClick,
  disabled,
  className,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full pr-3 pl-2 text-body/[1.25] text-current',
        'disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        className,
      )}
    >
      <IconWrapper>
        <IconPlus />
      </IconWrapper>
      <span>{label}</span>
    </button>
  );
}

/** "Done" closing a cloud's adding mode: an underlined text button. */
export function TagDoneButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-8 shrink-0 cursor-pointer items-center px-3 text-body/[1.25] text-current underline underline-offset-2"
    >
      {navCopy.tagCloud.done}
    </button>
  );
}

/**
 * The cloud as a menu section (Add feed, Edit feed): the tinted block holds
 * a small heading (+ optional Clear), an optional hint, and the chips or the
 * inline "New tag" form, so adding a tag never leaves the cloud.
 */
export function TagCloudSection({
  heading,
  onClear,
  clearDisabled,
  hint,
  children,
}: {
  heading: string;
  /** Shown as "Clear" at the right of the heading when set. */
  onClear?: () => void;
  clearDisabled?: boolean;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-(--nav-radius-item) bg-(--card-fill) px-1 pt-2.5 pb-1.5">
      <div className="flex items-baseline gap-2 pr-1 pl-2.5">
        <span className="flex-1 text-small text-(--nav-fg-muted)">{heading}</span>
        {onClear ? (
          <button
            type="button"
            onClick={onClear}
            disabled={clearDisabled}
            className="cursor-pointer px-2 text-small text-(--nav-fg) underline underline-offset-2 disabled:cursor-not-allowed"
          >
            {navCopy.tagCloud.clear}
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
 * Naming a new tag inside a cloud section: field, then Cancel / Add tag.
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
  const copy = navCopy.addFeed.added;
  const submit = async () => {
    if (flow.loading || !flow.title.trim()) return;
    const ok = await flow.add();
    if (ok) {
      toast.success(readerCopy.toasts.tagAdded);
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
        label={copy.newTagLabel}
        value={flow.title}
        onChange={flow.setTitle}
        placeholder={copy.newTagPlaceholder}
        disabled={flow.loading}
        autoFocus
      />
      {flow.error ? <Note tone="error">{flow.error}</Note> : null}
      <div className="flex items-center justify-end gap-2">
        <QuietButton onClick={onClose}>{copy.cancel}</QuietButton>
        <PrimaryButton
          type="button"
          onClick={() => void submit()}
          disabled={flow.loading || !flow.title.trim()}
        >
          {flow.loading ? copy.adding : copy.addTag}
        </PrimaryButton>
      </div>
    </div>
  );
}
