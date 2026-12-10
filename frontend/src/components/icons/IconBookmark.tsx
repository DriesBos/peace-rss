/**
 * Save: a bookmark with a V notch, same 16px grid and line weight as
 * IconCheck. `filled` shows the saved state.
 */
export const IconBookmark = ({ filled = false }: { filled?: boolean }) => {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 16 16" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="0.966"
        strokeLinejoin="miter"
        fill={filled ? 'currentColor' : 'none'}
        d="M3.5 1.5h9v13L8 10.25 3.5 14.5z"
      />
    </svg>
  );
};
