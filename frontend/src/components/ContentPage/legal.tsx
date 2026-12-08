// The text of /terms and /privacy lives in src/content/legal.json, so the
// landing and app styles always say the same thing. It is a DRAFT for Dries's
// review, written from what the code does on 8 December 2026: not legal
// advice, have it checked before relying on it.
import legal from '@/content/legal.json';
import { renderRichText, type ContentClasses } from './richText';

type LegalSection = { title: string; paragraphs?: string[]; list?: string[]; after?: string[] };
type LegalDoc = { title: string; description: string; intro: string[]; sections: LegalSection[] };
export type LegalKind = 'terms' | 'privacy';

export const LEGAL_UPDATED: string = legal.updated;
export const LEGAL: Record<LegalKind, LegalDoc> = { terms: legal.terms, privacy: legal.privacy };

/** The intro and sections of Terms or Privacy, styled by the caller. */
export function LegalBody({ kind, classes }: { kind: LegalKind; classes: ContentClasses }) {
  const doc = LEGAL[kind];
  const p = (text: string) => <p key={text}>{renderRichText(text, classes.link)}</p>;
  return (
    <>
      {doc.intro.map(p)}
      {doc.sections.map((section) => (
        <section key={section.title} className={classes.section}>
          <h2 className={classes.heading}>{section.title}</h2>
          {section.paragraphs?.map(p)}
          {section.list ? (
            <ul className={classes.list}>
              {section.list.map((item) => (
                <li key={item}>{renderRichText(item, classes.link)}</li>
              ))}
            </ul>
          ) : null}
          {section.after?.map(p)}
        </section>
      ))}
    </>
  );
}
