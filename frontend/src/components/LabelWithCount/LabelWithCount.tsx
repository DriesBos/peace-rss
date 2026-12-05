'use client';

import { cn } from '@/lib/cn';

type LabelWithCountProps = {
  count: number | string;
  children: React.ReactNode;
  as?: 'div' | 'span';
  className?: string;
};

export function LabelWithCount({
  count,
  children,
  as: Component = 'div',
  className,
}: LabelWithCountProps) {
  return (
    <Component
      className={cn('flex items-baseline justify-between text-fg', className)}
    >
      {children}
      {(typeof count === 'string' ||
        (typeof count === 'number' && count > 0)) && (
        <span className="translate-x-px -translate-y-1.5 text-micro text-fg-muted">
          {count}
        </span>
      )}
    </Component>
  );
}
