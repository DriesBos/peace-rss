'use client';

import { useRef } from 'react';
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
  return (
    <LandingModal open={open} onClose={onClose} title="Feedback" initialFocus={emailRef}>
      {/* Mounted only while open, so each opening starts empty; the email
          used to sign in on this device is filled in. */}
      {open ? (
        <FeedbackForm variant="landing" source="landing" defaultEmail={storedEmail()} emailRef={emailRef} onDone={onClose} />
      ) : null}
    </LandingModal>
  );
}
