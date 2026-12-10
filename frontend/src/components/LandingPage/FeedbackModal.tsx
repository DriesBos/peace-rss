'use client';

import { useRef, useState } from 'react';
import { landingCopy } from '@/content/landing';
import { FeedbackForm } from '@/components/Feedback/FeedbackForm';
import { LandingModal } from './LandingModal';

const LAST_EMAIL_KEY = 'komorebi:last-email';

function storedEmail(): string {
  try {
    return window.localStorage.getItem(LAST_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

/** The landing footer's Feedback: the form in the landing's modal card. */
export function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const emailRef = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState(false);
  const close = () => {
    setSent(false);
    onClose();
  };
  return (
    <LandingModal open={open} onClose={close} title={sent ? landingCopy.modal.feedbackSent : landingCopy.modal.feedbackTitle} initialFocus={emailRef}>
      {/* Mounted only while open, so each opening starts empty; the email
          used to sign in on this device is filled in. */}
      {open ? (
        <div className="-mt-2 flex flex-col gap-6">
          {sent ? null : <p className="text-[15px]/[1.45] text-[#4b4f54]">{landingCopy.feedback.intro}</p>}
          <FeedbackForm
            variant="landing"
            source="landing"
            defaultEmail={storedEmail()}
            emailRef={emailRef}
            onSent={() => setSent(true)}
            onDone={close}
          />
        </div>
      ) : null}
    </LandingModal>
  );
}
