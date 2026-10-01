'use client';

import type { ReactNode, RefObject } from 'react';
import { useCallback, useEffect, useRef } from 'react';

/*
 * ReUI Scrollspy (reui.io/docs/components/scrollspy), vendored. Adapted to the
 * repository's strict types without assertions, and the click listeners are
 * now removed on cleanup (the original re-created each handler, so removal
 * never matched and every re-render added another listener).
 */
export interface ScrollspyProps {
  children: ReactNode;
  targetRef?: RefObject<HTMLElement | Document | null | undefined>;
  onUpdate?: (id: string) => void;
  offset?: number;
  smooth?: boolean;
  className?: string;
  dataAttribute?: string;
  history?: boolean;
}

type ScrollTarget = HTMLElement | Document | null | undefined;

/** The element whose scroll position is measured: a ScrollArea's viewport, the target, or the page. */
function measuredElement(target: ScrollTarget): HTMLElement | null {
  if (target === null || target === undefined) {
    return null;
  }
  if (target instanceof Document) {
    return target.documentElement;
  }
  const viewport = target.querySelector('[data-slot="scroll-area-viewport"]');
  return viewport instanceof HTMLElement ? viewport : target;
}

/** What `scrollTo` is called on: the window for the page, otherwise the measured element. */
function scrollingTarget(target: ScrollTarget): HTMLElement | Window | null {
  return target instanceof Document ? window : measuredElement(target);
}

function scrollTopOf(element: HTMLElement): number {
  if (element === document.documentElement) {
    return window.scrollY !== 0 ? window.scrollY : document.documentElement.scrollTop;
  }
  return element.scrollTop;
}

export function Scrollspy({
  children,
  targetRef,
  onUpdate,
  className,
  offset = 0,
  smooth = true,
  dataAttribute = 'scrollspy',
  history = true,
}: ScrollspyProps) {
  const selfRef = useRef<HTMLDivElement | null>(null);
  const anchorElementsRef = useRef<HTMLElement[]>([]);
  const prevIdTracker = useRef<string | null>(null);

  const offsetFor = useCallback(
    (anchor: Element): number => {
      const dataOffset = anchor.getAttribute(`data-${dataAttribute}-offset`);
      return dataOffset === null || dataOffset === '' ? offset : Number.parseInt(dataOffset, 10);
    },
    [dataAttribute, offset],
  );

  // Marks the active anchor, syncs the URL hash and reports the section.
  const setActiveSection = useCallback(
    (sectionId: string | null, force = false) => {
      if (sectionId === null || sectionId === '') {
        return;
      }
      for (const item of anchorElementsRef.current) {
        if (item.getAttribute(`data-${dataAttribute}-anchor`) === sectionId) {
          item.setAttribute('data-active', 'true');
        } else {
          item.removeAttribute('data-active');
        }
      }
      onUpdate?.(sectionId);
      if (history && (force || prevIdTracker.current !== sectionId)) {
        window.history.replaceState({}, '', `#${sectionId}`);
      }
      prevIdTracker.current = sectionId;
    },
    [dataAttribute, history, onUpdate],
  );

  const handleScroll = useCallback(() => {
    const anchors = anchorElementsRef.current;
    const scrollElement = measuredElement(targetRef?.current);
    if (anchors.length === 0 || scrollElement === null) {
      return;
    }
    const scrollTop = scrollTopOf(scrollElement);

    // The anchor whose section is closest to, but not past, the top.
    let activeIdx = 0;
    let minDelta = Infinity;
    anchors.forEach((anchor, idx) => {
      const sectionId = anchor.getAttribute(`data-${dataAttribute}-anchor`);
      const section = sectionId === null ? null : document.getElementById(sectionId);
      if (section === null) {
        return;
      }
      const top = section.offsetTop - offsetFor(anchor);
      const delta = Math.abs(top - scrollTop);
      if (top <= scrollTop && delta < minDelta) {
        minDelta = delta;
        activeIdx = idx;
      }
    });

    // At the bottom of the container the last section wins.
    if (scrollTop + scrollElement.clientHeight >= scrollElement.scrollHeight - 2) {
      activeIdx = anchors.length - 1;
    }
    setActiveSection(anchors[activeIdx]?.getAttribute(`data-${dataAttribute}-anchor`) ?? null);
  }, [targetRef, dataAttribute, offsetFor, setActiveSection]);

  const scrollToAnchor = useCallback(
    (anchor: HTMLElement) => {
      const sectionId =
        anchor.getAttribute(`data-${dataAttribute}-anchor`)?.replace('#', '') ?? null;
      const section = sectionId === null ? null : document.getElementById(sectionId);
      if (section === null) {
        return;
      }
      scrollingTarget(targetRef?.current)?.scrollTo({
        top: section.offsetTop - offsetFor(anchor),
        left: 0,
        behavior: smooth ? 'smooth' : 'auto',
      });
      setActiveSection(sectionId, true);
    },
    [dataAttribute, offsetFor, smooth, targetRef, setActiveSection],
  );

  useEffect(() => {
    const self = selfRef.current;
    anchorElementsRef.current =
      self === null
        ? []
        : Array.from(self.querySelectorAll<HTMLElement>(`[data-${dataAttribute}-anchor]`));

    const clickHandlers = new Map<HTMLElement, (event: Event) => void>();
    for (const anchor of anchorElementsRef.current) {
      const onClick = (event: Event): void => {
        event.preventDefault();
        scrollToAnchor(anchor);
      };
      clickHandlers.set(anchor, onClick);
      anchor.addEventListener('click', onClick);
    }

    // Capture-phase window listener: catches the target's scroll even if the ref is set later.
    const onScroll = (event: Event): void => {
      const target = scrollingTarget(targetRef?.current);
      if (
        target === window ||
        (target instanceof HTMLElement &&
          event.target instanceof Node &&
          target.contains(event.target))
      ) {
        handleScroll();
      }
    };
    window.addEventListener('scroll', onScroll, true);

    // A section named in the URL hash is scrolled to once the page has laid out.
    const initialTimeout = setTimeout(() => {
      const hash = CSS.escape(window.location.hash.replace('#', ''));
      if (hash !== '') {
        const anchor = document.querySelector<HTMLElement>(
          `[data-${dataAttribute}-anchor="${hash}"]`,
        );
        if (anchor !== null) {
          scrollToAnchor(anchor);
        }
      }
      handleScroll();
    }, 100);

    return () => {
      window.removeEventListener('scroll', onScroll, true);
      for (const [anchor, onClick] of clickHandlers) {
        anchor.removeEventListener('click', onClick);
      }
      clearTimeout(initialTimeout);
    };
  }, [targetRef, handleScroll, dataAttribute, scrollToAnchor]);

  return (
    <div data-slot="scrollspy" className={className} ref={selfRef}>
      {children}
    </div>
  );
}
