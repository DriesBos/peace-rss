'use client';

import { Button } from '@/components/Button/Button';

type TagOption = {
  id: number;
  title: string;
};

type TagPickerProps = {
  label?: string;
  tags: TagOption[];
  selectedIds: number[];
  onToggle: (tagId: number, on: boolean) => void;
  disabled?: boolean;
  emptyHint?: string;
};

/** A row of tags that toggle on and off, like the header bar. */
export function TagPicker({
  label,
  tags,
  selectedIds,
  onToggle,
  disabled = false,
  emptyHint,
}: TagPickerProps) {
  return (
    <div className="flex w-full flex-col gap-2" role="group" aria-label={label}>
      {label ? <span className="text-body text-fg">{label}</span> : null}
      {tags.length === 0 ? (
        emptyHint ? (
          <span className="text-body text-fg-muted">{emptyHint}</span>
        ) : null
      ) : (
        <div className="flex flex-row flex-wrap gap-x-4 gap-y-2">
          {tags.map((tag) => {
            const isOn = selectedIds.includes(tag.id);
            return (
              <Button
                key={tag.id}
                type="button"
                variant="nav"
                active={isOn}
                aria-pressed={isOn}
                className="text-fg-muted data-[active=true]:text-fg"
                onClick={() => onToggle(tag.id, !isOn)}
                disabled={disabled}
              >
                <span>{tag.title}</span>
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
