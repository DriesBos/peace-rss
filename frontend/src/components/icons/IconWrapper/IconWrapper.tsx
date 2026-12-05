import { cn } from '@/lib/cn';

interface IconWrapperProps {
  variant?: 'default' | 'wide' | 'inverted' | 'small';
  children: React.ReactNode;
  className?: string;
  mirrored?: boolean;
  as?: 'div' | 'span';
}

export const IconWrapper: React.FC<IconWrapperProps> = ({
  variant = 'default',
  children,
  className,
  mirrored,
  as: Component = 'div',
}) => {
  return (
    <Component
      className={cn(
        'relative inline-flex size-(--size-icon) items-center justify-center',
        'transition-[color] duration-(--duration-base) ease-[ease]',
        'data-[variant=wide]:w-(--size-icon-lg)',
        'data-[variant=inverted]:text-app',
        'data-[variant=small]:size-(--size-icon-sm)',
        '[&_:is(svg,img)]:absolute [&_:is(svg,img)]:top-0 [&_:is(svg,img)]:left-0',
        '[&_:is(svg,img)]:size-full [&_:is(svg,img)]:object-contain [&_:is(svg,img)]:text-inherit',
        className,
      )}
      data-variant={variant}
      data-mirrored={mirrored}
    >
      {children}
    </Component>
  );
};
