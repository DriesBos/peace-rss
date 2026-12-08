import type { ReactNode } from 'react';
import about from '@/content/about.json';
import { renderRichText, type ContentClasses } from './richText';

type AboutBlock =
  | { type: 'lead' | 'heading' | 'paragraph'; text: string }
  | { type: 'numbered'; items: string[] }
  | { type: 'support' };

export const ABOUT = about as { title: string; description: string; blocks: AboutBlock[] };

/**
 * The About text from src/content/about.json, styled by the caller. The
 * support block is the one interactive part: each style passes its own.
 */
export function AboutBody({ classes, support }: { classes: ContentClasses; support: ReactNode }) {
  return (
    <>
      {ABOUT.blocks.map((block, i) => {
        switch (block.type) {
          case 'lead':
            return (
              <p key={i} className={classes.lead}>
                {renderRichText(block.text, classes.link)}
              </p>
            );
          case 'heading':
            return (
              <h2 key={i} className={classes.heading}>
                {block.text}
              </h2>
            );
          case 'paragraph':
            return <p key={i}>{renderRichText(block.text, classes.link)}</p>;
          case 'numbered':
            return (
              <ol key={i} className={classes.numbered}>
                {block.items.map((item) => (
                  <li key={item}>{renderRichText(item, classes.link)}</li>
                ))}
              </ol>
            );
          case 'support':
            return <div key={i}>{support}</div>;
        }
      })}
    </>
  );
}
