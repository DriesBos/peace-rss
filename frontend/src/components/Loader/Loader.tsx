import { cn } from '@/lib/cn';
import { readerCopy } from '@/content/reader';

type LoaderProps = {
  label?: string;
  /** Fill the parent and center there; default centers in a 50svh block. */
  fill?: boolean;
  className?: string;
};

export function Loader({
  label = readerCopy.pages.loading,
  fill = false,
  className,
}: LoaderProps) {
  return (
    <div
      className={cn(
        'flex min-h-[50svh] w-full items-center justify-center px-gutter',
        'data-[fill=true]:h-full data-[fill=true]:min-h-0',
        className,
      )}
      data-fill={fill}
      role="status"
      aria-live="polite"
    >
      <span
        className={cn(
          'relative inline-block pb-[2px] text-body text-fg',
          'after:underline-bar after:origin-left after:bg-fg after:animate-sweep',
          'motion-reduce:after:animate-none motion-reduce:after:opacity-50',
        )}
      >
        {label}
      </span>
    </div>
  );
}
