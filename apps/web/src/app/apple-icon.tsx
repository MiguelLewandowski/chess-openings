import { ImageResponse } from 'next/og'

// iOS home-screen icon. Safari does not take the SVG favicon here, so the Casa Philidor symbol
// (pawn with a fork of moves, the chosen square in green) is drawn at 180px on the paper color.
// Full-bleed: iOS rounds the corners itself.
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

const INK = '#16181d'
const GREEN = '#0f8460'

const SYMBOL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -0.5 48 48" width="120" height="120">
  <rect fill="${INK}" x="11" y="41" width="26" height="5" rx="1.5"/>
  <path fill="${INK}" d="M17.5 41 L20 30 H28 L30.5 41 Z"/>
  <rect fill="${INK}" x="16.5" y="27" width="15" height="3.5" rx="1.5"/>
  <circle fill="${INK}" cx="24" cy="22" r="5.5"/>
  <path stroke="${INK}" d="M24 16.5 V12.5 L14 5.5 M24 12.5 L34 5.5" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect fill="${INK}" x="8" y="1" width="8" height="8" rx="1.5"/>
  <rect fill="${GREEN}" x="32" y="1" width="8" height="8" rx="1.5"/>
</svg>`

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fbfbfa' }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img, not next/image */}
        <img src={`data:image/svg+xml;base64,${Buffer.from(SYMBOL).toString('base64')}`} width={120} height={120} alt="" />
      </div>
    ),
    size,
  )
}
