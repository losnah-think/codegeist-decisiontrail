import type { Block } from './types';

interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

const LEAF_BLOCKS = new Set(['paragraph', 'heading', 'decisionItem', 'taskItem', 'codeBlock']);
const CONTEXT_KIND: Record<string, Block['kind']> = {
  decisionItem: 'decision',
  taskItem: 'task',
  listItem: 'listItem',
  tableCell: 'tableCell',
  tableHeader: 'tableCell',
  blockquote: 'quote',
};

function inlineText(node: AdfNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return ' ';
  if (['mention', 'emoji', 'status'].includes(node.type)) return String(node.attrs?.text ?? node.attrs?.shortName ?? '');
  if (node.type === 'inlineCard') return String(node.attrs?.url ?? '');
  if (node.type === 'date' && node.attrs?.timestamp) return new Date(Number(node.attrs.timestamp)).toISOString().slice(0, 10);
  return (node.content ?? []).map(inlineText).join('');
}

/** Flattens a Confluence page body (Atlassian Document Format) into readable blocks in reading order. */
export function adfToBlocks(doc: AdfNode | string): Block[] {
  const root: AdfNode = typeof doc === 'string' ? JSON.parse(doc) : doc;
  const blocks: Block[] = [];
  const walk = (node: AdfNode, kind: Block['kind']) => {
    const here = node.type === 'heading' ? 'heading' : (CONTEXT_KIND[node.type] ?? kind);
    if (LEAF_BLOCKS.has(node.type)) {
      const text = inlineText(node).replace(/\s+/g, ' ').trim();
      if (text) blocks.push({ index: blocks.length, kind: here, text });
      return;
    }
    (node.content ?? []).forEach((child) => walk(child, here));
  };
  walk(root, 'paragraph');
  return blocks;
}
