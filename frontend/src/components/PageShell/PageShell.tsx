import { GlobalKeybindings } from '@/components/GlobalKeybindings/GlobalKeybindings';

/** Shared wrapper for the reader and the text pages (Tips, Updates…). */
export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative z-1 min-h-[inherit]">
      <GlobalKeybindings />
      {children}
    </div>
  );
}
