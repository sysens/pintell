import { type View, type ViewTerms, isVisible, toView, viewTerms } from './geometry';
import type { Hub, HubLabel, Route } from './routes';

/** Caption per labelled hub, already upper-cased in the page's locale. */
export type GlobeLabels = Readonly<Record<HubLabel, string>>;

export interface GlobeScene {
  /** Land dots as unit vectors, flattened x, y, z. */
  readonly dots: Float32Array;
  readonly hubs: readonly Hub[];
  readonly routes: readonly Route[];
  readonly labels: GlobeLabels;
}

/** Reference arc orange, and the lighter shades its pulses run in. */
const ARC_RGB = '244, 83, 0';
const PULSE_RGB = '255, 131, 74';
const HEAD = '#ffd1b0';
const HEAD_GLOW = '#ff5500';

/** Depth bands for dot opacity: dots fade towards the limb. */
const DOT_BANDS = 6;
/** Seconds for one pulse to cross an arc; a quiet gap (share of a crossing) follows. */
const PULSE_SECONDS = 3.4;
const PULSE_GAP = 0.8;
/** Share of the arc lit at once. */
const PULSE_LENGTH = 0.24;
/** Radius of the dotted sphere relative to half the square, just inside the lit rim. */
const SPHERE = 0.465 * 0.985;
const LABEL_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function bandAlpha(band: number): number {
  return 0.16 + 0.84 * Math.pow((band + 0.5) / DOT_BANDS, 0.8);
}

/**
 * Draws the dotted globe, its financing arcs and hub captions onto a 2D
 * canvas. Every buffer is allocated once; a frame only writes into them.
 */
export class GlobeRenderer {
  private readonly scratch = new Float32Array(3);
  private readonly screen: Float32Array;
  private readonly arcScreen: Float32Array;
  private dpr = 1;
  private size = 0;
  private radius = 0;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly scene: GlobeScene,
  ) {
    this.screen = new Float32Array(scene.dots.length);
    const longest = Math.max(0, ...scene.routes.map((route) => route.points.length));
    this.arcScreen = new Float32Array(longest);
  }

  /** Matches the backing store to the element's CSS width (the canvas is square). */
  resize(cssSize: number, dpr: number): void {
    this.dpr = dpr;
    this.size = Math.max(1, Math.round(cssSize * dpr));
    this.radius = (this.size / 2) * (SPHERE / 0.5);
    const canvas = this.ctx.canvas;
    if (canvas.width !== this.size || canvas.height !== this.size) {
      canvas.width = this.size;
      canvas.height = this.size;
    }
  }

  draw(view: View, seconds: number, animate: boolean): void {
    const terms = viewTerms(view);
    this.ctx.clearRect(0, 0, this.size, this.size);
    this.drawShade();
    this.drawDots(terms);
    for (const route of this.scene.routes) {
      this.drawRoute(route, terms, animate ? seconds : null);
    }
    this.drawHubs(terms);
  }

  /**
   * The planet's night side: black over the disc, thinning out at the edge so
   * the rim light behind it shows only as a band, as on the reference.
   */
  private drawShade(): void {
    const { ctx } = this;
    const centre = this.size / 2;
    const outer = (this.size / 2) * (0.465 / 0.5);
    const shade = ctx.createRadialGradient(centre, centre, 0, centre, centre, outer);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0.94)');
    shade.addColorStop(0.72, 'rgba(0, 0, 0, 0.88)');
    shade.addColorStop(0.9, 'rgba(0, 0, 0, 0.45)');
    shade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(centre, centre, outer, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawDots(terms: ViewTerms): void {
    const { dots } = this.scene;
    const { screen, scratch, ctx } = this;
    const centre = this.size / 2;
    for (let offset = 0; offset < dots.length; offset += 3) {
      toView(dots[offset] ?? 0, dots[offset + 1] ?? 0, dots[offset + 2] ?? 0, terms, scratch, 0);
      const depth = scratch[2] ?? 0;
      screen[offset] = centre + (scratch[0] ?? 0) * this.radius;
      screen[offset + 1] = centre - (scratch[1] ?? 0) * this.radius;
      screen[offset + 2] =
        depth <= 0.02 ? -1 : Math.min(DOT_BANDS - 1, Math.floor(depth * DOT_BANDS));
    }
    const side = 1.3 * this.dpr;
    const half = side / 2;
    for (let band = 0; band < DOT_BANDS; band += 1) {
      ctx.fillStyle = `rgba(255, 255, 255, ${bandAlpha(band).toFixed(3)})`;
      for (let offset = 0; offset < screen.length; offset += 3) {
        if (screen[offset + 2] === band) {
          ctx.fillRect((screen[offset] ?? 0) - half, (screen[offset + 1] ?? 0) - half, side, side);
        }
      }
    }
  }

  /** Projects an arc into `arcScreen` as sx, sy, visible (1 or 0); returns its point count. */
  private projectRoute(route: Route, terms: ViewTerms): number {
    const { points } = route;
    const { arcScreen, scratch } = this;
    const centre = this.size / 2;
    for (let offset = 0; offset < points.length; offset += 3) {
      toView(
        points[offset] ?? 0,
        points[offset + 1] ?? 0,
        points[offset + 2] ?? 0,
        terms,
        scratch,
        0,
      );
      const x = scratch[0] ?? 0;
      const y = scratch[1] ?? 0;
      arcScreen[offset] = centre + x * this.radius;
      arcScreen[offset + 1] = centre - y * this.radius;
      arcScreen[offset + 2] = isVisible(x, y, scratch[2] ?? 0) ? 1 : 0;
    }
    return points.length / 3;
  }

  private drawRoute(route: Route, terms: ViewTerms, seconds: number | null): void {
    const { ctx, arcScreen, dpr } = this;
    const count = this.projectRoute(route, terms);
    ctx.lineCap = 'round';
    ctx.lineWidth = dpr;
    ctx.strokeStyle = `rgba(${ARC_RGB}, 0.42)`;
    ctx.beginPath();
    let drawing = false;
    for (let index = 0; index < count; index += 1) {
      const x = arcScreen[index * 3] ?? 0;
      const y = arcScreen[index * 3 + 1] ?? 0;
      if (arcScreen[index * 3 + 2] === 1) {
        if (drawing) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        drawing = true;
      } else {
        drawing = false;
      }
    }
    ctx.stroke();
    if (seconds !== null) {
      this.drawPulse(route, count, seconds);
    }
  }

  /** A lit stretch travelling from bank to region, brightest at its head. */
  private drawPulse(route: Route, count: number, seconds: number): void {
    const { ctx, arcScreen, dpr } = this;
    const cycle = 1 + PULSE_GAP;
    const head = ((seconds / PULSE_SECONDS + route.phase * cycle) % cycle) - PULSE_LENGTH / 2;
    const last = count - 1;
    const from = Math.max(0, Math.floor((head - PULSE_LENGTH) * last));
    const to = Math.min(last, Math.ceil(head * last));
    ctx.lineWidth = 1.6 * dpr;
    for (let index = from; index < to; index += 1) {
      const visible = arcScreen[index * 3 + 2] === 1 && arcScreen[(index + 1) * 3 + 2] === 1;
      if (!visible) continue;
      const share = (index / last - (head - PULSE_LENGTH)) / PULSE_LENGTH;
      ctx.strokeStyle = `rgba(${PULSE_RGB}, ${Math.max(0, Math.min(1, share)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(arcScreen[index * 3] ?? 0, arcScreen[index * 3 + 1] ?? 0);
      ctx.lineTo(arcScreen[(index + 1) * 3] ?? 0, arcScreen[(index + 1) * 3 + 1] ?? 0);
      ctx.stroke();
    }
    if (head < 0 || head > 1 || arcScreen[to * 3 + 2] !== 1) return;
    ctx.save();
    ctx.shadowColor = HEAD_GLOW;
    ctx.shadowBlur = 10 * dpr;
    ctx.fillStyle = HEAD;
    ctx.beginPath();
    ctx.arc(arcScreen[to * 3] ?? 0, arcScreen[to * 3 + 1] ?? 0, 1.8 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawHubs(terms: ViewTerms): void {
    const { ctx, scratch, dpr } = this;
    const centre = this.size / 2;
    for (const hub of this.scene.hubs) {
      const { x, y, z } = hub.position;
      toView(x, y, z, terms, scratch, 0);
      const depth = scratch[2] ?? 0;
      if (depth < 0.05) continue;
      const alpha = Math.min(1, (depth - 0.05) / 0.25);
      const sx = centre + (scratch[0] ?? 0) * this.radius;
      const sy = centre - (scratch[1] ?? 0) * this.radius;
      ctx.fillStyle = `rgba(${ARC_RGB}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${ARC_RGB}, ${(alpha * 0.35).toFixed(3)})`;
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.arc(sx, sy, 5 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      if (hub.label !== null) {
        this.drawLabel(this.scene.labels[hub.label], sx, sy, alpha);
      }
    }
  }

  /** A black caption tag beside a hub, flipped left when it would leave the canvas. */
  private drawLabel(text: string, sx: number, sy: number, alpha: number): void {
    const { ctx, dpr } = this;
    ctx.font = `600 ${(10 * dpr).toFixed(1)}px ${LABEL_FONT}`;
    const width = ctx.measureText(text).width + 12 * dpr;
    const height = 18 * dpr;
    const gap = 8 * dpr;
    const left = sx + gap + width > this.size ? sx - gap - width : sx + gap;
    const top = sy - gap - height;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(left, top, width, height);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = dpr;
    ctx.strokeRect(left + dpr / 2, top + dpr / 2, width - dpr, height - dpr);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, left + 6 * dpr, top + height / 2 + dpr / 2);
    ctx.globalAlpha = 1;
  }
}
