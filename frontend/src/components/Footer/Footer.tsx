const linkClass = 'text-body/[1.25] text-fg no-underline';

export function Footer() {
  return (
    <div className="flex h-[200px] flex-col">
      <ul className="flex list-none items-center justify-between">
        <li>
          <a className={linkClass} href="mailto:info@driesbos.com">
            Feedback
          </a>
        </li>
        <li>
          <a className={linkClass} href="https://peace.blog/newsletter">
            Newsletter
          </a>
        </li>
        <li>
          <a className={linkClass} href="https://www.instagram.com/dries_bos">
            IG
          </a>
        </li>
      </ul>
    </div>
  );
}
