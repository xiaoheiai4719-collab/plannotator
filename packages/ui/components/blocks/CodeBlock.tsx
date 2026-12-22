import React, { useState, useRef, useEffect, useCallback, useContext } from 'react';
import type { Block } from '../../types';
import { CodeBlockFrameContext } from './CodeBlockFrame';
import { copyTextToClipboard } from '../../utils/clipboard';
import { applyHighlight, codeBlockClassName, codeBlockKeepsLayout } from '../../utils/codeHighlight';
import { useFenceTheme } from '../../hooks/useFenceTheme';
import { sourceLineAttrs } from '../../utils/sourceLineAttrs';

interface CodeBlockProps {
  block: Block;
  onHover?: (element: HTMLElement) => void;
  onLeave?: () => void;
  isHovered: boolean;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ block, onHover, onLeave }) => {
  const [copied, setCopied] = useState(false);
  const [wrapOverride, setWrapOverride] = useState<boolean | undefined>();
  const containerRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLElement>(null);
  const fenceTheme = useFenceTheme();

  // Highlight on mount, on content/language change, and whenever the palette
  // changes. Language-less fences stay plain text (#1212) — nothing is guessed.
  useEffect(() => {
    if (codeRef.current) {
      codeRef.current.className = codeBlockClassName(block.language);
      applyHighlight(codeRef.current, block.content, block.language, fenceTheme);
    }
  }, [block.content, block.language, fenceTheme]);

  const handleCopy = useCallback(async () => {
    if (await copyTextToClipboard(block.content)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      console.error('Failed to copy');
    }
  }, [block.content]);

  const handleMouseEnter = () => {
    if (containerRef.current && onHover) {
      onHover(containerRef.current);
    }
  };

  // Build className for code element
  const codeClassName = codeBlockClassName(block.language);
  // Whole-file data documents can contain intentional column alignment or long
  // prose values. Let the reader override the heuristic without changing the
  // text or the layout of ordinary Markdown fences.
  const isCodeDocument = typeof block.contentStartLine === 'number';
  const autoWrap = !codeBlockKeepsLayout(block.content);
  const wrapLines = isCodeDocument ? wrapOverride ?? autoWrap : autoWrap;
  // A host's tools beside Copy (CodeBlockFrame.ts); none: the block as it always was.
  const Frame = useContext(CodeBlockFrameContext);

  const copyButton = (alone: boolean) => (
      <button
        onClick={handleCopy}
        className={`${alone ? 'absolute top-2 right-2 z-10 ' : ''}p-1.5 rounded-md bg-muted/80 hover:bg-muted text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity`}
        title={copied ? 'Copied!' : 'Copy code'}
        data-code-copy=""
      >
        {copied ? (
          <svg className="w-4 h-4 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        ) : (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        )}
      </button>
  );

  const draw = (tools: React.ReactNode) => (
    <div
      ref={containerRef}
      className="relative group my-5"
      data-block-id={block.id}
      // A whole-file code document: its text is the source, so the
      // highlighter measures a selection's real offset in it.
      data-content-start-line={typeof block.contentStartLine === 'number' ? block.contentStartLine : undefined}
      onMouseEnter={onHover ? handleMouseEnter : undefined}
      onMouseLeave={onLeave}
      {...sourceLineAttrs(block)}
    >
      {tools || isCodeDocument ? (
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1" data-code-tools="">
          {tools}
          {isCodeDocument && (
            <button
              type="button"
              title="Wrap lines"
              aria-label="Wrap lines"
              aria-pressed={wrapLines}
              onClick={() => setWrapOverride(!wrapLines)}
              className={`annotation-exclude select-none p-1.5 rounded-md hover:bg-muted hover:text-foreground ${wrapLines ? 'bg-muted text-foreground' : 'bg-muted/80 text-muted-foreground'}`}
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18M3 12h14a3 3 0 0 1 0 6h-2m0 0 2-2m-2 2 2 2M3 18h8" />
              </svg>
            </button>
          )}
          {copyButton(false)}
        </div>
      ) : (
        copyButton(true)
      )}
      {/* Code reads left to right whatever the text around it. */}
      <pre dir="ltr" className="rounded-lg text-[13px] overflow-x-auto bg-muted/50 border border-border/30">
        <code
          ref={codeRef}
          className={codeClassName}
          data-keep-layout={wrapLines ? undefined : ''}
        >{block.content}</code>
      </pre>
    </div>
  );
  return Frame ? <Frame block={block} renderBlock={draw} /> : draw(null);
};
