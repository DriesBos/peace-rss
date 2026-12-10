import React from 'react';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/cn';

/* Label underline shared by primary and nav: a bar under the first span. */
const label = [
  'btn-label:inline-block btn-label:w-auto btn-label:pb-[2px]',
  'btn-label:transition-[width] btn-label:duration-(--duration-slow) btn-label:ease-[ease-in]',
  'btn-label:after:underline-bar btn-label:after:transition-[background]',
  'btn-label:after:duration-(--duration-base) btn-label:after:ease-[ease]',
];

export const buttonVariants = cva(
  [
    'relative inline-flex cursor-pointer items-center whitespace-nowrap',
    'transition-colors duration-(--duration-fast) ease-[ease]',
    '[&_span]:relative',
    '[&_svg]:rotate-0 [&_svg]:transition-transform [&_svg]:duration-(--duration-fast) [&_svg]:ease-[ease]',
    'data-[icon=plus]:data-[active=true]:[&_svg]:rotate-135',
    'data-[collapse=true]:btn-label:w-0! data-[collapse=true]:btn-label:overflow-hidden',
    'disabled:cursor-not-allowed disabled:text-fg-muted',
    'disabled:btn-label:after:bg-transparent!',
  ],
  {
    variants: {
      variant: {
        // Text with a permanent underline.
        primary: [
          'flex-row gap-2 text-body/[1.25] transition-[gap] duration-(--duration-base)',
          ...label,
          'btn-label:overflow-visible btn-label:after:bg-fg',
          'data-[collapse=true]:gap-0!',
        ],
        category: '',
        // Underline on hover and when active.
        nav: [
          'flex-row gap-2 text-body/[1.25] transition-[gap] duration-(--duration-base)',
          ...label,
          'btn-label:after:bg-transparent',
          'data-[active=true]:btn-label:after:bg-fg hover:btn-label:after:bg-fg',
          'data-[collapse=true]:gap-0! data-[collapse=true]:[&_span]:w-0!',
          'data-[collapse=true]:btn-label:after:bg-fg',
        ],
        // Icon only, no text.
        icon: '',
      },
    },
    defaultVariants: { variant: 'primary' },
  },
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'category' | 'nav' | 'icon';
  icon?: 'plus' | 'menu' | 'search' | 'close' | 'bookmark' | 'categories';
  children: React.ReactNode;
  active?: boolean;
  className?: string;
  count?: number;
  collapse?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  children,
  className,
  active = false,
  count,
  icon,
  collapse,
  ...props
}) => {
  const shouldShowCount = typeof count === 'number';

  return (
    <button
      className={cn(buttonVariants({ variant }), className)}
      data-active={active}
      data-icon={icon}
      data-collapse={collapse}
      {...props}
    >
      {children}
      {shouldShowCount && (
        <span
          data-count
          className="-translate-x-[5px] -translate-y-1.5 text-micro text-fg-muted"
        >
          {count}
        </span>
      )}
    </button>
  );
};
