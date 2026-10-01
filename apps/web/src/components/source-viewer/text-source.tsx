'use client';

import type { TextBlock } from '@pintell/contracts';
import { cn } from '@pintell/ui';
import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';

import { scrollWithin } from '@/lib/dom/viewport';
import { blocksOf, normaliseRanges, segmentBlock, type TextSpanRange } from '@/lib/source/segments';

export interface TextSourceProps {
  text: string;
  blocks: readonly TextBlock[];
  /** Ranges to mark, e.g. the active requirement's quote or a cited passage. */
  marks: readonly TextSpanRange[];
  /** Notes above the text (not located, shown as text because…). */
  notes?: ReactNode;
  className?: string;
}

const BLOCK_CLASSES: Record<TextBlock['tag'], string> = {
  p: 'mb-3',
  h3: 'text-heading mt-4 mb-2 text-sm font-bold',
  h4: 'text-heading mt-3 mb-1.5 text-sm font-semibold',
  li: "relative mb-1.5 pl-4 before:absolute before:left-1 before:content-['•']",
  blockquote: 'border-l-2 pl-3 italic mb-3',
};

/**
 * The canonical text with the quote marked, in the source's own paragraphs.
 * List items are drawn as bulleted paragraphs: blocks arrive flat, and an
 * `<li>` outside a list is invalid markup. The first mark is centred in the
 * pane only (never the window) whenever the marks change.
 */
export function TextSource({ text, blocks, marks, notes, className }: TextSourceProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const merged = useMemo(() => normaliseRanges(marks, text.length), [marks, text.length]);
  const rendered = useMemo(
    () =>
      blocksOf(text, blocks).map((block) => ({
        block,
        segments: segmentBlock(text, block, merged),
      })),
    [text, blocks, merged],
  );

  useLayoutEffect(() => {
    const box = container.current;
    const target = box?.querySelector<HTMLElement>('mark[data-mark]');
    if (box && target) {
      scrollWithin(box, target);
    }
  }, [merged]);

  return (
    <div
      ref={container}
      className={cn(
        'h-full overflow-y-auto overscroll-contain px-4 py-3 text-[0.8125rem] leading-relaxed',
        className,
      )}
    >
      {notes}
      {rendered.map(({ block, segments }) => {
        const Tag = block.tag === 'li' ? 'p' : block.tag;
        return (
          <Tag
            key={`${String(block.start)}-${String(block.end)}`}
            className={BLOCK_CLASSES[block.tag]}
          >
            {segments.map((segment, index) =>
              segment.marked ? (
                <mark
                  key={index}
                  data-mark=""
                  className="bg-warning/30 ring-warning/50 rounded-[2px] px-0.5 text-inherit ring-1"
                >
                  {segment.text}
                </mark>
              ) : (
                <span key={index} className="whitespace-pre-line">
                  {segment.text}
                </span>
              ),
            )}
          </Tag>
        );
      })}
    </div>
  );
}
