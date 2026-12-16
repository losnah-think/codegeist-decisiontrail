import type { Block } from './types';

const normalize = (s: string) =>
  s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const MIN_QUOTE = 8;

/** Index of the block that contains the quote verbatim, preferring the hinted index. Undefined when the quote is not in the page. */
export function locateQuote(blocks: Block[], quote: string, hint?: number): number | undefined {
  const q = normalize(quote);
  if (q.length < MIN_QUOTE) return undefined;
  const hinted = blocks.find((b) => b.index === hint);
  if (hinted && normalize(hinted.text).includes(q)) return hinted.index;
  return blocks.find((b) => normalize(b.text).includes(q))?.index;
}

/** True when a piece of text contains the quote verbatim (whitespace and smart quotes ignored). */
export function textContains(text: string, quote: string): boolean {
  const q = normalize(quote);
  return q.length >= MIN_QUOTE && normalize(text).includes(q);
}
