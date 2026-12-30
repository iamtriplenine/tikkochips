import { useRef, useState } from 'react'
import './BloomButton.css'

// Bouton "éclosion" : au clic il se referme en boule, la fleur tourne et des pétales s'envolent.
const PETALS = Array.from({ length: 14 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 14
  const far = i % 2 ? 80 : 125
  return { '--x': `${Math.cos(angle) * far}px`, '--y': `${Math.sin(angle) * far}px`, '--r': `${i * 77}deg`, '--d': `${(i % 3) * 40}ms` }
})

export default function BloomButton({ label, onComplete }) {
  const done = useRef(false)
  const [open, setOpen] = useState(false)

  const click = () => {
    if (done.current) return
    done.current = true
    setOpen(true)
    navigator.vibrate?.(30)
    setTimeout(() => onComplete?.(), 800)
  }

  return (
    <div className={`bloom${open ? ' is-open' : ''}`}>
      <button type="button" className="bloom-btn" onClick={click} aria-label={label} aria-busy={open}>
        <svg className="bloom-flower" viewBox="-20 -20 40 40" aria-hidden="true">
          {[0, 72, 144, 216, 288].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <path d="M0 0C-9-6-8-16 0-19C8-16 9-6 0 0Z" />
            </g>
          ))}
          <circle r="4" />
        </svg>
        <span className="bloom-label">{label}</span>
      </button>
      {open && PETALS.map((style, i) => <i key={i} className="bloom-petal" style={style} aria-hidden="true" />)}
    </div>
  )
}
