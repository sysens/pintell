'use client';

import { useEffect, useState, type RefObject } from 'react';

/**
 * Centres `target` inside `container`, moving nothing else. `scrollIntoView`
 * scrolls every scrollable ancestor, so "show in source" moved the window too
 * and the requirement the vendor was reading slid away (legacy lesson).
 */
export function scrollWithin(container: HTMLElement, target: HTMLElement): void {
  const outer = container.getBoundingClientRect();
  const inner = target.getBoundingClientRect();
  const delta = inner.top - outer.top - (outer.height - inner.height) / 2;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  container.scrollTo({ top: container.scrollTop + delta, behavior: reduced ? 'auto' : 'smooth' });
}

/**
 * True once the element has come near the viewport ("near", not "visible": a
 * page that starts painting only when on screen is a page the reader watches
 * appear). Stays true. Without IntersectionObserver everything counts as near.
 */
export function useNearViewport(
  ref: RefObject<HTMLElement | null>,
  rootMargin = '150% 0px',
): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const element = ref.current;
    if (near || element === null) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [near, ref, rootMargin]);
  return near;
}

/** The element's content width in CSS pixels, following resizes (0 before layout). */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry !== undefined) {
        setWidth(Math.floor(entry.contentRect.width));
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return width;
}
