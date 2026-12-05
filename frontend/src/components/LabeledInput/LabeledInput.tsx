'use client';

import type { HTMLInputTypeAttribute } from 'react';

type LabeledInputProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  type?: HTMLInputTypeAttribute;
};

export function LabeledInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  disabled = false,
  type = 'text',
}: LabeledInputProps) {
  return (
    <div className="flex w-full flex-col gap-2">
      <label htmlFor={id} className="text-body text-fg">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={[
          'w-full min-w-[150px] appearance-none rounded-sm border border-fg-muted bg-transparent px-2 pt-[5px] pb-[6px]',
          'text-(length:--text-body) text-fg placeholder:text-(length:--text-body) placeholder:text-fg-muted',
          'transition-[border-color,opacity] duration-(--duration-base) ease-[ease]',
          'focus:border-fg focus:outline-none disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
        ].join(' ')}
      />
    </div>
  );
}
