import { useId } from 'react'

const TAU = Math.PI * 2

// Génère une forme de "fleur" (pétales) en coordonnées polaires
function blob(R, amp, petals, phase = 0, n = 200) {
  let d = ''
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * TAU
    const r = R + amp * Math.cos(petals * t + phase)
    const x = (r * Math.cos(t)).toFixed(2)
    const y = (r * Math.sin(t)).toFixed(2)
    d += `${i ? 'L' : 'M'}${x} ${y}`
  }
  return d + 'Z'
}

const SHAPES = {
  back: blob(114, 16, 6, 0),
  mid: blob(108, 13, 6, Math.PI / 6),
  front: blob(103, 10, 5, 0.4),
}

export default function Orb({ size = 280, inner = 84, children }) {
  const uid = useId().replace(/:/g, '')
  const id = (n) => `${uid}-${n}`

  return (
    <div className="orb" style={{ width: size, height: size }}>
      <svg viewBox="-140 -140 280 280" width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id={id('deep')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7d0d19" />
            <stop offset="1" stopColor="#ff2d3a" />
          </linearGradient>
          <linearGradient id={id('hot')} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff3b47" />
            <stop offset="1" stopColor="#ff9142" />
          </linearGradient>
          <linearGradient id={id('cream')} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#ffe9cf" />
            <stop offset="0.6" stopColor="#ffd0c4" />
            <stop offset="1" stopColor="#c9b6ff" />
          </linearGradient>
          <radialGradient id={id('core')} cx="50%" cy="38%" r="75%">
            <stop offset="0" stopColor="#4a0f17" />
            <stop offset="1" stopColor="#1b0408" />
          </radialGradient>
        </defs>

        <g className="spin-a" opacity="0.95">
          <path d={SHAPES.back} fill={`url(#${id('deep')})`} />
        </g>
        <g className="spin-b" opacity="0.92" style={{ mixBlendMode: 'screen' }}>
          <path d={SHAPES.mid} fill={`url(#${id('hot')})`} />
        </g>
        <g className="spin-c" opacity="0.5">
          <path d={SHAPES.front} fill={`url(#${id('cream')})`} />
        </g>

        <circle r={inner} fill={`url(#${id('core')})`} />
        <circle r={inner} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" />
      </svg>
      <div className="orb-center">{children}</div>
    </div>
  )
}
