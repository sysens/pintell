'use client';

import { cn } from '@pintell/ui';
import { useEffect, useRef } from 'react';

import { type View, unpackDots } from './geometry';
import { DISC_INSET, GLOW_LAYERS } from './glow';
import { type GlobeLabels, GlobeRenderer } from './renderer';
import { buildHubs, buildRoutes } from './routes';

/** Central Asia faces the viewer on load; the north leans in so the region sits high. */
const START_LON = (64 * Math.PI) / 180;
const TILT = 0.42;
/** Radians per second: a full turn in a little over two minutes. */
const SPIN = 0.045;
const MAX_DPR = 2;

/**
 * The landing hero's globe: a black planet lit amber and blue at the rim, its
 * land drawn in dots, with arcs carrying each bank's financing to the focus
 * region. Decorative, so hidden from assistive technology.
 *
 * The rim light is plain CSS and shows at once; the dots (Natural Earth land,
 * public domain, sampled on a Fibonacci sphere) load as a separate chunk after
 * hydration. It spins only while on screen, and holds still for readers who
 * asked for reduced motion.
 */
export function HeroGlobe({ labels, className }: { labels: GlobeLabels; className?: string }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { worldbank, adb, ebrd, home } = labels;

  useEffect(() => {
    const frame = frameRef.current;
    const context = canvasRef.current?.getContext('2d') ?? null;
    if (frame === null || context === null) {
      return;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const startedAt = performance.now();
    let renderer: GlobeRenderer | null = null;
    let onScreen = true;
    let frameId = 0;
    let disposed = false;

    const paint = (now: number): void => {
      frameId = 0;
      if (renderer === null || disposed) return;
      const seconds = (now - startedAt) / 1000;
      const view: View = { lon: START_LON - (still.matches ? 0 : seconds * SPIN), tilt: TILT };
      renderer.draw(view, seconds, !still.matches);
      if (!still.matches && onScreen) {
        frameId = requestAnimationFrame(paint);
      }
    };
    const schedule = (): void => {
      if (frameId === 0 && !disposed) frameId = requestAnimationFrame(paint);
    };
    const fit = (): void => {
      renderer?.resize(frame.clientWidth, Math.min(window.devicePixelRatio, MAX_DPR));
      schedule();
    };

    const resizeObserver = new ResizeObserver(fit);
    resizeObserver.observe(frame);
    const visibility = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      if (onScreen) schedule();
    });
    visibility.observe(frame);
    still.addEventListener('change', schedule);

    void import('./land-dots.json').then(({ default: packed }) => {
      if (disposed) return;
      renderer = new GlobeRenderer(context, {
        dots: unpackDots(packed),
        hubs: buildHubs(),
        routes: buildRoutes(),
        labels: { worldbank, adb, ebrd, home },
      });
      fit();
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      visibility.disconnect();
      still.removeEventListener('change', schedule);
    };
  }, [worldbank, adb, ebrd, home]);

  return (
    <div
      ref={frameRef}
      aria-hidden="true"
      className={cn('pointer-events-none relative aspect-square w-full select-none', className)}
    >
      <div
        className="@container absolute rotate-180"
        style={{ inset: `${(DISC_INSET * 100).toFixed(1)}%` }}
      >
        {GLOW_LAYERS.map((layer) => (
          <div key={layer.id} style={layer.style} />
        ))}
      </div>
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
    </div>
  );
}
