'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { IconArrowLeft } from '@/components/icons/IconArrowLeft';
import { IconWrapper } from '@/components/icons/IconWrapper/IconWrapper';
import { cn } from '@/lib/cn';

export type BackButtonProps = Omit<
  ComponentProps<typeof Link>,
  'href' | 'children'
> & {
  href?: ComponentProps<typeof Link>['href'];
  label?: string;
  ariaLabel?: string;
};

export function BackButton({
  href = '/',
  className,
  label = 'Back',
  ariaLabel = 'Back to home',
  ...props
}: BackButtonProps) {
  return (
    <Link
      {...props}
      href={href}
      className={cn(
        'sticky top-0 z-1 inline-flex items-end gap-2 px-gutter text-body/[1.25] text-fg',
        className,
      )}
      aria-label={ariaLabel}
    >
      <IconWrapper variant="wide">
        <IconArrowLeft />
      </IconWrapper>
      <span>{label}</span>
    </Link>
  );
}
