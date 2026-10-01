'use client';

import { cn } from '@pintell/ui';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';

/** Narrowest docked pane, and the least the reading column keeps. */
export const MIN_PANE_PX = 320;
export const MIN_MAIN_PX = 420;
const KEY_STEP_PX = 32;

export const PANE_WIDTH_VARIABLE = '--pane-width';

function clampWidth(px: number): number {
  const max = Math.max(MIN_PANE_PX, window.innerWidth - MIN_MAIN_PX);
  return Math.round(Math.min(Math.max(px, MIN_PANE_PX), max));
}

export interface PaneResizerProps {
  /** The docked pane on the right whose width this seam controls. */
  paneRef: RefObject<HTMLElement | null>;
  paneId: string;
  /** Called once per gesture with the final width; null returns to the default. */
  onCommit: (width: number | null) => void;
  label: string;
  className?: string;
}

/**
 * The seam between the reading column and a docked pane, as a window splitter
 * (`role="separator"`). Ported from the legacy dock with its two fixes: the
 * drag is tracked on `window` for the whole gesture (a lost pointer capture
 * left the seam stuck to the cursor), and the width is written to the pane's
 * CSS variable until release, then committed to React once (re-rendering the
 * page on every pointermove made it lurch). Keyboard: arrows by a step,
 * Home/End for the extremes, Enter for the default width.
 */
export function PaneResizer({ paneRef, paneId, onCommit, label, className }: PaneResizerProps) {
  const [dragging, setDragging] = useState(false);
  const [current, setCurrent] = useState<number | null>(null);
  const endGesture = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      endGesture.current?.();
    },
    [],
  );

  const paneWidth = useCallback(
    (): number => paneRef.current?.getBoundingClientRect().width ?? MIN_PANE_PX,
    [paneRef],
  );

  const write = useCallback(
    (px: number) => {
      paneRef.current?.style.setProperty(PANE_WIDTH_VARIABLE, `${String(px)}px`);
    },
    [paneRef],
  );

  function startDrag(event: PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0 || endGesture.current !== null) {
      return;
    }
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = paneWidth();
    let live = startWidth;
    setDragging(true);
    const move = (moved: globalThis.PointerEvent): void => {
      live = clampWidth(startWidth + (startX - moved.clientX));
      write(live);
    };
    const end = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', end);
      document.body.classList.remove('select-none');
      endGesture.current = null;
      setDragging(false);
      setCurrent(live);
      onCommit(live);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', end);
    document.body.classList.add('select-none');
    endGesture.current = end;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const width = paneWidth();
    const commit = (next: number | null): void => {
      event.preventDefault();
      if (next !== null) {
        write(next);
      } else {
        paneRef.current?.style.removeProperty(PANE_WIDTH_VARIABLE);
      }
      setCurrent(next);
      onCommit(next);
    };
    switch (event.key) {
      case 'ArrowLeft':
        commit(clampWidth(width + KEY_STEP_PX));
        break;
      case 'ArrowRight':
        commit(clampWidth(width - KEY_STEP_PX));
        break;
      case 'Home':
        commit(MIN_PANE_PX);
        break;
      case 'End':
        commit(clampWidth(Number.POSITIVE_INFINITY));
        break;
      case 'Enter':
        commit(null);
        break;
      default:
        break;
    }
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-controls={paneId}
      aria-label={label}
      aria-valuemin={MIN_PANE_PX}
      aria-valuenow={current ?? undefined}
      tabIndex={0}
      onPointerDown={startDrag}
      onKeyDown={onKeyDown}
      className={cn(
        'group focus-visible:ring-ring relative hidden w-2 shrink-0 cursor-col-resize touch-none items-center justify-center outline-none focus-visible:ring-2 lg:flex',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'bg-border group-hover:bg-sky h-full w-px transition-colors',
          dragging && 'bg-sky w-0.5',
        )}
      />
    </div>
  );
}
