import type { CSSProperties } from 'react';

/**
 * The globe's rim light: a black disc lit orange from one side and blue from
 * the other, built from stacked box-shadows (the same palette as the
 * reference hero: amber #ffbc75 / #ff834a / #ff5500 and blue #75bcff /
 * #4781ff / #0046dd / #012fff). The "plus" layers add light rather than paint
 * over it, which is what makes the rims glow on a dark stage.
 *
 * Lengths are written in the reference's rem and converted to container
 * units, so the light scales with the disc instead of staying a fixed width.
 */

/** cqi per reference rem: the reference disc is ~880px wide at 16px per rem. */
const CQI_PER_REM = 1.9;

function len(rem: number): string {
  return rem === 0 ? '0' : `${(rem * CQI_PER_REM).toFixed(3)}cqi`;
}

function shadow(
  x: number,
  y: number,
  blur: number,
  spread: number,
  color: string,
  inset = false,
): string {
  return `${inset ? 'inset ' : ''}${len(x)} ${len(y)} ${len(blur)} ${len(spread)} ${color}`;
}

const disc: CSSProperties = { position: 'absolute', inset: 0, borderRadius: '9999px' };

export interface GlowLayer {
  readonly id: 'amber' | 'blue' | 'blue-light' | 'amber-light';
  readonly style: CSSProperties;
}

/** Bottom to top. The group holding them is turned half a circle, as in the reference. */
export const GLOW_LAYERS: readonly GlowLayer[] = [
  {
    id: 'amber',
    style: {
      ...disc,
      backgroundColor: '#000',
      boxShadow: [
        shadow(0, 0.081, 0.162, 0, '#ffbc75'),
        shadow(0, 0.647, 1.3, 0, '#ff834a'),
        shadow(0, -5.5, 3.8, -4.2, '#ff5500', true),
        shadow(0, -5.6, 8, 0.57, '#321500', true),
      ].join(', '),
    },
  },
  {
    id: 'blue',
    style: {
      ...disc,
      boxShadow: [
        shadow(0, 7.1, 7.2, -2.4, '#012fff', true),
        shadow(0, 18.8, 14.2, -4.1, '#021777', true),
      ].join(', '),
    },
  },
  {
    id: 'blue-light',
    style: {
      ...disc,
      backgroundColor: '#000',
      mixBlendMode: 'plus-lighter',
      boxShadow: [
        shadow(-0.081, -0.081, 0.24, -2.5, '#75bcff'),
        shadow(-0.323, -0.323, 1.3, -3.1, '#4781ff'),
        shadow(-0.647, -0.97, 3.2, 0, '#0046dd'),
        shadow(0, 2.6, 5, -2.1, '#8dedff', true),
      ].join(', '),
    },
  },
  {
    id: 'amber-light',
    style: {
      ...disc,
      backgroundColor: '#000',
      mixBlendMode: 'plus-lighter',
      boxShadow: shadow(0, -2.8, 2.3, -2.1, '#ffd1b0', true),
    },
  },
];

/** The disc sits this far inside the square the canvas covers, per side. */
export const DISC_INSET = 0.035;
