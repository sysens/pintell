import { BrandMark } from '@pintell/ui';
import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/**
 * Home-screen icon for iOS: a white square (the system rounds it and allows no
 * transparency) with the logo's black disc inside; the white shows through the π.
 */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#ffffff',
      }}
    >
      <BrandMark size={148} style={{ color: '#000000' }} />
    </div>,
    size,
  );
}
