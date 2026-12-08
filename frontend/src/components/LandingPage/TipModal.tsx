'use client';

import { SupportForm } from '@/components/Support/SupportForm';
import { landingCopy } from '@/content/landing';
import { LandingModal } from './LandingModal';

/**
 * The landing's tip wording, now in src/content/landing.ts (`landingCopy.tip`).
 * The footer link says "Donate" (the owner's choice); the payment copy speaks
 * of tips, since Stripe only allows donation wording for registered charities.
 */
export const TIP_COPY = landingCopy.tip;

/**
 * The footer's Tip link opens this instead of /support (which stays for
 * direct links and the wallet's return). The form is the app's SupportForm,
 * with its colours set to the landing's light card.
 */
export function TipModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <LandingModal open={open} onClose={onClose} title={TIP_COPY.title}>
      <div className="-mt-2 flex flex-col gap-6">
        <p className="text-[15px]/[1.45] text-[#4b4f54]">{TIP_COPY.lead}</p>
        <div className="[--nav-fg-muted:#4b4f54] [--nav-fg:#1f2124] [--nav-radius-item:9999px] [--nav-selected:rgb(255_255_255/0.95)] [--nav-tab:rgb(31_33_36/0.07)]">
          <SupportForm variant="landing" />
        </div>
      </div>
    </LandingModal>
  );
}
