'use client';

import { useState } from 'react';

type SelectOption = {
  value: string;
  label: string;
};

type LabeledSelectProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  optionalHint?: string;
  label?: string;
  disabled?: boolean;
};

export function LabeledSelect({
  id,
  value,
  onChange,
  options,
  placeholder,
  optionalHint,
  label,
  disabled = false,
}: LabeledSelectProps) {
  const isEmpty = value.length === 0;
  const [isActive, setIsActive] = useState(false);

  return (
    <div className="flex w-full flex-col gap-2">
      {label ? (
        <label htmlFor={id} className="text-body text-fg">
          {label}
        </label>
      ) : null}

      <div className="relative flex w-full items-center rounded-sm bg-fg px-4 pt-[5px] pb-[6px]">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setIsActive(true)}
          onBlur={() => setIsActive(false)}
          disabled={disabled}
          className={[
            'size-full cursor-pointer appearance-none border-0 bg-transparent pr-16',
            'text-(length:--text-body) text-app',
            'transition-[border-color,opacity] duration-(--duration-base) ease-[ease]',
            'focus:outline-none disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled)',
          ].join(' ')}
        >
          {placeholder ? (
            <option value="" disabled hidden={isActive}>
              {placeholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {optionalHint && isEmpty ? (
          <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-body text-fg-muted">{optionalHint}</span>
        ) : null}
      </div>
    </div>
  );
}
