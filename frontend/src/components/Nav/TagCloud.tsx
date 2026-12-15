'use client';

import type { CSSProperties, ReactNode, Ref } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { navCopy } from '@/content/nav';
import { readerCopy } from '@/content/reader';
import { ActionButton, NavField, Note, PanelActions, PrimaryButton } from './navUi';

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
 * Chips are 24px, 4px apart and 4px inside, so a line is 28px. On the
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
        bare ? 'gap-1' : 'gap-1 rounded-(--nav-radius-item) bg-(--card-fill) p-1',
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

/** "Done" closing a cloud's adding mode. */
export function TagDoneButton({ onClick }: { onClick: () => void }) {
  return <ActionButton onClick={onClick}>{navCopy.tagCloud.done}</ActionButton>;
}

/**
 * The cloud as a menu section (Add feed, Edit feed): the tinted block holds
 * a small heading (+ optional New tag), an optional hint, and the
 * chips or the inline "New tag" form, so adding a tag never leaves the cloud.
 */
export function TagCloudSection({
  heading,
  onNewTag,
  newTagDisabled,
  newTagClassName,
  hint,
  children,
}: {
  heading: string;
  /** Shown as "New tag" at the right of the heading when set. */
  onNewTag?: () => void;
  newTagDisabled?: boolean;
  /** Extra classes for "New tag" (the first-tag guide pulse). */
  newTagClassName?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="nav-section flex flex-col gap-1 rounded-(--nav-radius-item) p-1 pt-1.5">
      <div className="flex items-center gap-2 pl-2.5">
        <span className="flex-1 text-small text-(--nav-fg-muted)">{heading}</span>
        {onNewTag ? (
          <ActionButton onClick={onNewTag} disabled={newTagDisabled} className={newTagClassName}>
            {navCopy.tagCloud.newTag}
          </ActionButton>
        ) : null}
      </div>
      {hint ? (
        <span className="pb-1 pl-2.5 text-small text-(--nav-fg-muted)">{hint}</span>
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
  /** Resolves to the new tag's id, or null when it failed. */
  add: (event?: { preventDefault(): void }) => Promise<number | null>;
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
  onCreated,
}: {
  id: string;
  flow: NewTagFlow;
  onClose: () => void;
  /** Called with the new tag's id, e.g. to select it for the feed at hand. */
  onCreated?: (tagId: number) => void;
}) {
  const copy = navCopy.tagCloud;
  const submit = async () => {
    if (flow.loading || !flow.title.trim()) return;
    const tagId = await flow.add();
    if (tagId !== null) {
      onCreated?.(tagId);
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
      <PanelActions
        className="p-0"
        secondary={<ActionButton onClick={onClose}>{copy.cancel}</ActionButton>}
        primary={
        <PrimaryButton
          type="button"
          onClick={() => void submit()}
          disabled={flow.loading || !flow.title.trim()}
        >
          {flow.loading ? copy.creating : copy.createTag}
        </PrimaryButton>
        }
      />
    </div>
  );
}
