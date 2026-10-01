import { useId } from 'react';

export interface YearCount {
  year: number;
  count: number;
}

export interface YearHistogramLabels {
  /** Accessible name of the chart and caption of its data table. */
  title: string;
  /** One sentence summarising the series, read after the name. */
  summary: string;
  year: string;
  count: string;
  /** Tooltip of one bar, e.g. "2019: 1 204 notices". */
  bar: (year: number, count: number) => string;
  empty: string;
}

export interface YearHistogramProps {
  data: readonly YearCount[];
  labels: YearHistogramLabels;
  formatNumber: (value: number) => string;
}

const WIDTH = 720;
const HEIGHT = 220;
const PAD = { top: 18, right: 8, bottom: 26, left: 48 };
const PLOT_WIDTH = WIDTH - PAD.left - PAD.right;
const PLOT_HEIGHT = HEIGHT - PAD.top - PAD.bottom;
const MAX_BAR_WIDTH = 24;
const BAR_GAP = 2;
const BAR_RADIUS = 4;

/** Round axis steps (1, 2, 2.5, 5 × 10ⁿ) up to at least `max`. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) {
    return [0];
  }
  const raw = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let value = 0; value < max + step; value += step) {
    ticks.push(value);
    if (value >= max) {
      break;
    }
  }
  return ticks;
}

/** Years in order, with the gaps filled by zero so the spacing stays honest. */
export function continuousYears(data: readonly YearCount[]): YearCount[] {
  if (data.length === 0) {
    return [];
  }
  const counts = new Map(data.map((row) => [row.year, row.count]));
  const years = data.map((row) => row.year);
  const first = Math.min(...years);
  const last = Math.max(...years);
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const year = first + index;
    return { year, count: counts.get(year) ?? 0 };
  });
}

/** A column rounded at its data end and square at the baseline. */
function columnPath(x: number, top: number, width: number, height: number): string {
  const r = Math.min(BAR_RADIUS, width / 2, height);
  const base = top + height;
  return [
    `M${String(x)} ${String(base)}`,
    `V${String(top + r)}`,
    `Q${String(x)} ${String(top)} ${String(x + r)} ${String(top)}`,
    `H${String(x + width - r)}`,
    `Q${String(x + width)} ${String(top)} ${String(x + width)} ${String(top + r)}`,
    `V${String(base)}`,
    'Z',
  ].join(' ');
}

function compact(value: number, formatNumber: (value: number) => string): string {
  return value >= 10_000 ? `${formatNumber(Math.round(value / 1000))}k` : formatNumber(value);
}

/**
 * Notices per publication year as an SVG column chart: one series in greys, a hairline
 * grid, the busiest year drawn in full ink and labelled. Each column carries a tooltip and
 * darkens under the pointer, and a visually hidden table gives screen readers (and
 * copy-paste) the same numbers.
 */
export function YearHistogram({ data, labels, formatNumber }: YearHistogramProps) {
  const titleId = useId();
  const descriptionId = useId();
  const rows = continuousYears(data);
  if (rows.length === 0) {
    return <p className="text-muted-foreground py-6 text-center text-sm">{labels.empty}</p>;
  }

  const ticks = niceTicks(Math.max(...rows.map((row) => row.count)));
  const scaleMax = ticks.at(-1) ?? 1;
  const band = PLOT_WIDTH / rows.length;
  const barWidth = Math.min(MAX_BAR_WIDTH, Math.max(1, band - BAR_GAP));
  const peak = rows.reduce((best, row) => (row.count > best.count ? row : best));
  const labelEvery = Math.ceil(36 / band);
  const y = (value: number) =>
    PAD.top + PLOT_HEIGHT - (value / Math.max(scaleMax, 1)) * PLOT_HEIGHT;

  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
        role="img"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="h-auto w-full text-[11px]"
      >
        <title id={titleId}>{labels.title}</title>
        <desc id={descriptionId}>{labels.summary}</desc>
        {ticks.map((tick) => (
          <g key={tick} aria-hidden="true">
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-border"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(tick) + 4}
              textAnchor="end"
              className="fill-muted-foreground"
            >
              {compact(tick, formatNumber)}
            </text>
          </g>
        ))}
        {rows.map((row, index) => {
          const x = PAD.left + index * band + (band - barWidth) / 2;
          const top = y(row.count);
          const height = row.count > 0 ? Math.max(PAD.top + PLOT_HEIGHT - top, 1) : 0;
          return (
            <g key={row.year} data-year={row.year} className="group/bar">
              <title>{labels.bar(row.year, row.count)}</title>
              <rect
                x={PAD.left + index * band}
                y={PAD.top}
                width={band}
                height={PLOT_HEIGHT}
                fill="transparent"
              />
              {height > 0 ? (
                <path
                  d={columnPath(x, top, barWidth, height)}
                  className={
                    row === peak
                      ? 'fill-foreground'
                      : 'fill-foreground/45 group-hover/bar:fill-foreground/80 transition-[fill] duration-150 motion-reduce:transition-none'
                  }
                />
              ) : null}
              {row === peak && row.count > 0 ? (
                <text
                  x={x + barWidth / 2}
                  y={top - 5}
                  textAnchor="middle"
                  className="fill-foreground font-semibold"
                  aria-hidden="true"
                >
                  {compact(row.count, formatNumber)}
                </text>
              ) : null}
              {index % labelEvery === 0 ? (
                <text
                  x={x + barWidth / 2}
                  y={HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground"
                  aria-hidden="true"
                >
                  {row.year}
                </text>
              ) : null}
            </g>
          );
        })}
        <line
          x1={PAD.left}
          x2={WIDTH - PAD.right}
          y1={PAD.top + PLOT_HEIGHT}
          y2={PAD.top + PLOT_HEIGHT}
          className="stroke-control"
          strokeWidth={1}
          aria-hidden="true"
        />
      </svg>
      <table className="sr-only">
        <caption>{labels.title}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.year}</th>
            <th scope="col">{labels.count}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.year}>
              <th scope="row">{row.year}</th>
              <td>{formatNumber(row.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
