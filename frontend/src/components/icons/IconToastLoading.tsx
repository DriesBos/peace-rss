/** Loading toast: one line arc that spins (still with reduced motion). */
export const IconToastLoading = ({}) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      className="animate-spin motion-reduce:animate-none"
    >
      <path stroke="currentColor" strokeWidth="0.966" d="M8 1.5a6.5 6.5 0 1 1-6.5 6.5" />
    </svg>
  );
};
