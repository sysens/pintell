'use client';

import { Button, cn } from '@pintell/ui';
import { ChevronDownIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { reflowLines } from '@/lib/format/plain-text';

/** Texts longer than this open clamped, so the blocks below stay within reach. */
const CLAMP_AFTER_CHARACTERS = 900;

export interface CollapsibleTextProps {
  text: string;
  labels: { expand: string; collapse: string };
  className?: string;
}

/**
 * Plain text as the bank wrote it (its own line breaks kept, a PDF's page
 * wraps joined up), clamped when long with a control to read the rest. The
 * whole text is in the page either way, so search, print and screen readers
 * get all of it.
 */
export function CollapsibleText({ text, labels, className }: CollapsibleTextProps) {
  const long = text.length > CLAMP_AFTER_CHARACTERS;
  const [expanded, setExpanded] = useState(!long);
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div
        id={id}
        className={cn(
          'text-sm leading-relaxed break-words whitespace-pre-line',
          !expanded &&
            'max-h-48 overflow-hidden [mask-image:linear-gradient(to_bottom,black_65%,transparent)] print:max-h-none print:[mask-image:none]',
        )}
      >
        {reflowLines(text)}
      </div>
      {long ? (
        <Button
          variant="link"
          size="sm"
          aria-expanded={expanded}
          aria-controls={id}
          className="w-fit px-0 max-sm:h-11 print:hidden"
          onClick={() => {
            setExpanded((value) => !value);
          }}
        >
          {expanded ? labels.collapse : labels.expand}
          <ChevronDownIcon aria-hidden="true" className={cn(expanded && 'rotate-180')} />
        </Button>
      ) : null}
    </div>
  );
}
