import { BrandMark } from '@pintell/ui';
import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Home-screen icon for iOS: square (the system rounds it), navy with the white mark. */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#184263',
        color: '#ffffff',
      }}
    >
      <BrandMark size={140} style={{ color: '#ffffff' }} />
    </div>,
    size,
  );
}
