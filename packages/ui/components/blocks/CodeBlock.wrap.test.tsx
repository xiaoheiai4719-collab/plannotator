/** A data file can wrap long lines without changing its source or Markdown fences. DOM_TESTS=1. */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CodeBlock } from './CodeBlock';
import { codeDocumentBlocks, parseMarkdownToBlocks, exportAnnotations } from '../../utils/parser';
import { AnnotationType } from '../../types';

const hasDom = typeof document !== 'undefined';
const source = 'key:  aligned\nlabel: "' + 'long text '.repeat(40) + 'ENDTARGET"';
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});
async function mount(block: ReturnType<typeof codeDocumentBlocks>[number]) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<CodeBlock block={block} isHovered={false} />));
  return host;
}
describe.if(hasDom)('whole-file code line wrapping', () => {
  test('can switch visual wrapping without mutating the code or physical annotation line', async () => {
    const [block] = codeDocumentBlocks(source, undefined);
    const element = await mount(block);
    const code = element.querySelector('pre code')!;
    const wrap = element.querySelector<HTMLButtonElement>('button[aria-label="Wrap lines"]');
    expect(wrap).not.toBeNull();
    expect(code.hasAttribute('data-keep-layout')).toBe(true);
    expect(wrap!.getAttribute('aria-pressed')).toBe('false');
    await act(async () => wrap!.click());
    expect(code.hasAttribute('data-keep-layout')).toBe(false);
    expect(wrap!.getAttribute('aria-pressed')).toBe('true');
    expect(code.textContent).toBe(source);
    const quote = 'ENDTARGET';
    const startOffset = source.indexOf(quote);
    const exported = exportAnnotations([block], [{
      id: 'a', blockId: block.id, type: AnnotationType.COMMENT, text: 'Long label',
      originalText: quote, startOffset, endOffset: startOffset + quote.length, createdA: 0,
    }]);
    expect(exported).toContain('(line 2) Feedback on: "ENDTARGET"');
    await act(async () => wrap!.click());
    expect(code.hasAttribute('data-keep-layout')).toBe(true);
    expect(code.textContent).toBe(source);
  });
  test('an aligned Markdown fence has no override and keeps its columns', async () => {
    const [block] = parseMarkdownToBlocks('```\nName    Type    Default\nport    number  5432\n```');
    const element = await mount(block);
    expect(element.querySelector('button[aria-label="Wrap lines"]')).toBeNull();
    expect(element.querySelector('pre code')!.hasAttribute('data-keep-layout')).toBe(true);
  });
});
