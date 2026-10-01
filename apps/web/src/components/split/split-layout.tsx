'use client';

import { Button } from '@pintell/ui';
import { XIcon } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

import { PANE_WIDTH_VARIABLE, PaneResizer } from './pane-resizer';

export interface SplitLayoutProps {
  /** The reading column; it is a size container, so its content adapts to the room it has. */
  main: ReactNode;
  /** The docked pane; null closes it. */
  pane: ReactNode;
  paneId: string;
  paneTitle: string;
  /** Dragged width in px, or null for the default share of the window. */
  width: number | null;
  onWidthChange: (width: number | null) => void;
  onClose: () => void;
  labels: { close: string; resize: string };
}

const DEFAULT_PANE_WIDTH = 'clamp(22rem, 42vw, 52rem)';

/**
 * The reading column with a docked pane beside it (source viewer, citation
 * dock): a column, not an overlay, so the claim and its source are read side
 * by side. Below the `lg` breakpoint the pane covers the page instead. The
 * reading column is a container (`@container`): what lives in it lays itself
 * out by the width it actually has, whether the room went to the pane or to a
 * smaller window (legacy D52), and it is capped while the pane is open so
 * dragging the seam never re-lays the page in mid-gesture (D56).
 */
export function SplitLayout({
  main,
  pane,
  paneId,
  paneTitle,
  width,
  onWidthChange,
  onClose,
  labels,
}: SplitLayoutProps) {
  const paneRef = useRef<HTMLElement | null>(null);
  const open = pane !== null;

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && paneRef.current?.contains(document.activeElement) === true) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const paneStyle = {
    [PANE_WIDTH_VARIABLE]: width === null ? DEFAULT_PANE_WIDTH : `${String(width)}px`,
  } as CSSProperties;

  return (
    <div className="flex min-h-0 flex-1 items-stretch">
      <div className="@container min-w-0 flex-1">{main}</div>
      {open ? (
        <>
          <PaneResizer
            paneRef={paneRef}
            paneId={paneId}
            onCommit={onWidthChange}
            label={labels.resize}
          />
          <aside
            ref={paneRef}
            id={paneId}
            aria-label={paneTitle}
            style={paneStyle}
            className="bg-card fixed inset-0 z-40 flex flex-col lg:sticky lg:top-0 lg:z-auto lg:h-dvh lg:w-(--pane-width) lg:shrink-0 lg:border-l"
          >
            <header className="bg-muted/40 flex items-center justify-between gap-2 border-b py-1.5 pr-2 pl-4">
              <h2 className="text-heading min-w-0 truncate text-sm font-semibold">{paneTitle}</h2>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label={labels.close}>
                <XIcon aria-hidden="true" />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-hidden">{pane}</div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
