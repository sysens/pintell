import { BrandMark } from '@pintell/ui';
import { ImageResponse } from 'next/og';

export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

/** The white disc sits this far inside the mark's rim, so no white fringe shows around it. */
const INSET = 8;

/**
 * The favicon and app icon: the logo as it is drawn, a black disc with a white
 * π. The mark itself is a disc with the π cut out, so a white disc goes behind
 * it; outside the disc the icon is transparent, and on a dark tab strip the π
 * still reads.
 */
export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: INSET,
          left: INSET,
          width: size.width - 2 * INSET,
          height: size.height - 2 * INSET,
          borderRadius: size.width,
          background: '#ffffff',
        }}
      />
      <BrandMark size={size.width} style={{ color: '#000000' }} />
    </div>,
    size,
  );
}
