import { useRef, useState } from 'react'
import { ArrowRightIcon } from './icons'

const HANDLE = 52
const PAD = 5

// Bouton "glisser pour entrer". Un simple appui ou la touche Espace fonctionnent aussi.
export default function SlideToEnter({ label = 'Glisser pour entrer', onComplete }) {
  const track = useRef(null)
  const drag = useRef({ active: false, startX: 0, moved: false })
  const done = useRef(false)
  const [x, setX] = useState(0)
  const [dragging, setDragging] = useState(false)

  const maxX = () => (track.current ? track.current.clientWidth - HANDLE - PAD * 2 : 0)

  const finish = () => {
    if (done.current) return
    done.current = true
    setX(maxX())
    setTimeout(() => onComplete?.(), 220)
  }

  const onDown = (e) => {
    if (done.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { active: true, startX: e.clientX - x, moved: false }
    setDragging(true)
  }

  const onMove = (e) => {
    if (!drag.current.active) return
    const next = Math.min(Math.max(e.clientX - drag.current.startX, 0), maxX())
    if (Math.abs(next) > 4) drag.current.moved = true
    setX(next)
  }

  const onUp = () => {
    if (!drag.current.active) return
    drag.current.active = false
    setDragging(false)
    if (!drag.current.moved || x >= maxX() * 0.85) finish()
    else setX(0)
  }

  const progress = maxX() ? x / maxX() : 0

  return (
    <div className="slide" ref={track}>
      <span className="slide-label" style={{ opacity: 1 - progress * 1.3 }}>
        {label}
      </span>
      <button
        type="button"
        className={`slide-handle${dragging ? ' is-dragging' : ''}`}
        style={{ transform: `translateX(${x}px)` }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={(e) => {
          if (e.key === ' ') {
            e.preventDefault()
            finish()
          }
        }}
        aria-label={label}
      >
        <ArrowRightIcon width={22} height={22} />
      </button>
    </div>
  )
}
