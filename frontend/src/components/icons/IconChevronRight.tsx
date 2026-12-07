/** Thin caret (no tail), pointing right. */
export const IconChevronRight = ({ className }: { className?: string }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 16 16"
      className={className}
      aria-hidden
    >
      <path stroke="currentColor" strokeWidth="0.966" d="M5.5 2l6 6-6 6" />
    </svg>
  );
};
