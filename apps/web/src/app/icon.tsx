import { BrandMark } from '@pintell/ui';
import { ImageResponse } from 'next/og';

export const size = { width: 512, height: 512 };
export const contentType = 'image/png';

/** The favicon and app icon: the brand mark in white on the navy of the site. */
export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#184263',
        borderRadius: 96,
        color: '#ffffff',
      }}
    >
      <BrandMark size={400} style={{ color: '#ffffff' }} />
    </div>,
    size,
  );
}
