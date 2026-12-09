'use client';

import Link from 'next/link';
import { landingCopy } from '@/content/landing';
import { KomorebiLight } from '@/components/LandingPage/KomorebiLight';
import { useLandingThemeColor } from '@/components/LandingPage/useLandingThemeColor';

const copy = landingCopy.notFound;

/**
 * 404 in the landing's hero style: "404" in the Komorebi logo lettering over
 * the moving light, a short line, then one way out. Signed out it goes home
 * (with Sign in as a link beside it, which opens the landing's sign-in modal); signed
 * in it goes back to the reader.
 */
export function NotFoundPage({ signedIn }: { signedIn: boolean }) {
  useLandingThemeColor();

  return (
    <div data-landing className="relative isolate flex min-h-lvh flex-col bg-[#cdd1d5] text-[#232323]">
      <KomorebiLight />
      <section className="mx-auto flex min-h-svh w-full max-w-[720px] flex-col items-center justify-center gap-8 px-4 py-16 text-center">
        <h1 className="font-logo text-[clamp(120px,22vw,280px)]/[0.9] font-normal tracking-[-0.02em] text-[#232323]">
          {copy.title}
        </h1>
        <p className="max-w-[520px] text-balance text-[18px]/[1.45] text-[#4b4f54] tablet:text-[20px]/[1.45]">{copy.lead}</p>
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-full border border-[rgb(255_255_255/0.6)] bg-[rgb(255_255_255/0.62)] px-5 text-[14px] whitespace-nowrap text-[#1f2124] backdrop-blur-[24px] transition-colors hover:bg-[rgb(255_255_255/0.85)]"
          >
            {signedIn ? copy.back : copy.home}
          </Link>
          {signedIn ? null : (
            <Link href="/?mode=signin" className="text-[14px] text-[#1f2124] underline underline-offset-4">
              {copy.signIn}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
