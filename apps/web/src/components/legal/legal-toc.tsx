'use client';

import { Scrollspy } from '@pintell/ui';
import { useEffect, useRef, useSyncExternalStore } from 'react';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeToMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

function reducedMotionOnServer(): boolean {
  return true;
}

/** Distance kept between the sticky header and a section heading scrolled to. */
const HEADER_OFFSET = 96;

/**
 * The table of contents of a legal page, with ReUI's Scrollspy marking the
 * section being read. Links are plain `#id` anchors, so they still work before
 * hydration and without JavaScript.
 */
export function LegalToc({
  title,
  sections,
}: {
  title: string;
  sections: readonly { id: string; title: string }[];
}) {
  const page = useRef<Document | null>(null);
  useEffect(() => {
    page.current = document;
  }, []);
  const reduced = useSyncExternalStore(
    subscribeToMotion,
    prefersReducedMotion,
    reducedMotionOnServer,
  );
  return (
    <nav aria-labelledby="legal-contents" className="flex flex-col gap-3">
      <h2
        id="legal-contents"
        className="text-muted-foreground text-xs font-semibold tracking-[0.06em] uppercase"
      >
        {title}
      </h2>
      <Scrollspy targetRef={page} offset={HEADER_OFFSET} smooth={!reduced} history={false}>
        <ol className="flex flex-col border-l">
          {sections.map((section, index) => (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                data-scrollspy-anchor={section.id}
                className="text-muted-foreground hover:text-heading focus-visible:ring-ring data-[active=true]:border-primary data-[active=true]:text-heading -ml-px flex min-h-11 items-baseline gap-2 border-l-2 border-transparent py-1.5 pl-4 text-sm leading-snug transition-colors duration-150 outline-none focus-visible:rounded-sm focus-visible:ring-2 data-[active=true]:font-semibold lg:min-h-0"
              >
                <span className="tabular-nums">{index + 1}.</span>
                <span>{section.title}</span>
              </a>
            </li>
          ))}
        </ol>
      </Scrollspy>
    </nav>
  );
}
