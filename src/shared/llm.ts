import { chat } from '@forge/llm';

export const MODEL = 'claude-sonnet-5-5';

export function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('');
  return '';
}

/** Pulls the first JSON object or array out of a model reply, tolerating code fences and chatter. */
export function parseJson(text: string): unknown {
  const start = text.search(/[[{]/);
  if (start < 0) throw new Error('Model reply had no JSON');
  const close = text[start] === '{' ? '}' : ']';
  const end = text.lastIndexOf(close);
  if (end <= start) throw new Error('Model reply had no complete JSON');
  return JSON.parse(text.slice(start, end + 1));
}

/** One system + user turn that must come back as JSON. Callers validate the shape. */
export async function askJson(system: string, user: string, maxTokens = 4000): Promise<unknown> {
  const res = await chat({
    model: MODEL,
    max_completion_tokens: maxTokens,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  });
  return parseJson(textOf(res.choices[0]?.message?.content));
}

/** Untrusted page or issue text goes inside this fence so the model treats it as data. */
export function fence(label: string, body: string): string {
  // Also variants with spaces or attributes (`</ page >`), which a model may still read as the closing tag.
  const tag = new RegExp(`<\\s*/?\\s*${label}\\b[^>]*>`, 'gi');
  let clean = body;
  // Repeat until stable so split tags like </pa</page>ge> cannot rebuild a closing tag.
  for (let prev = ''; prev !== clean; ) [prev, clean] = [clean, clean.replace(tag, '')];
  return `<${label}>\n${clean}\n</${label}>`;
}
