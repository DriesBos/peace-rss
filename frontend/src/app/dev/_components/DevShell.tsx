import Link from 'next/link';
import { EscapeToHome } from '@/components/EscapeToHome/EscapeToHome';
import { BackButton } from '@/components/BackButton/BackButton';
import { DEV_PAGES } from '@/lib/devTools';
import { cn } from '@/lib/cn';
import { dev } from './devClasses';

type DevShellProps = {
  current: (typeof DEV_PAGES)[number]['href'];
  intro?: React.ReactNode;
  children: React.ReactNode;
};

export function DevShell({ current, intro, children }: DevShellProps) {
  const page = DEV_PAGES.find((item) => item.href === current);

  return (
    <div className="relative min-h-full w-full text-fg">
      <EscapeToHome />
      <div className="flex flex-col gap-section pt-page-top pb-page-bottom">
        <BackButton />
        <div className="flex flex-col gap-12 px-gutter-story select-text">
          <nav className="flex flex-wrap gap-4" aria-label="Dev pages">
            {DEV_PAGES.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                data-active={item.href === current}
                className={cn(
                  'text-body/[1.25] text-fg-muted transition-colors duration-(--duration-base) ease-[ease] hover:text-fg',
                  'data-[active=true]:text-fg',
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <header className="flex flex-col gap-2">
            <h1>{page?.label}</h1>
            {intro ? <p className={dev.muted}>{intro}</p> : null}
          </header>
          {children}
        </div>
      </div>
    </div>
  );
}

type SectionProps = {
  title: string;
  note?: React.ReactNode;
  children: React.ReactNode;
};

export function DevSection({ title, note, children }: SectionProps) {
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 border-b border-line pb-2">
        <h2>{title}</h2>
        {note ? <p className={dev.muted}>{note}</p> : null}
      </div>
      {children}
    </section>
  );
}
