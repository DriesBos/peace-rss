/** Limits shared by the feedback form and POST /api/feedback. */
export const FEEDBACK_MIN = 5;
export const FEEDBACK_MAX = 5000;
export const FEEDBACK_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
export type FeedbackSource = 'landing' | 'app';
