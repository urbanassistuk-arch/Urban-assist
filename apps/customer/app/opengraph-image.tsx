import { ImageResponse } from 'next/og';

export const alt = 'Urban Assist — Home services, sorted.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// ponytail: literal hex (no design tokens/CSS vars) — ImageResponse renders
// outside the Tailwind pipeline, so rgb(var(--ink)) resolves to nothing.
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '96px',
          backgroundColor: '#092634',
        }}
      >
        <div style={{ width: '96px', height: '12px', backgroundColor: '#FF6E42', borderRadius: '6px' }} />
        <div style={{ marginTop: '32px', fontSize: '96px', fontWeight: 800, color: '#FFFFFF', lineHeight: 1 }}>
          Urban Assist
        </div>
        <div style={{ marginTop: '16px', fontSize: '44px', color: '#FFFFFF', opacity: 0.85 }}>
          Home services, sorted.
        </div>
      </div>
    ),
    { ...size },
  );
}
