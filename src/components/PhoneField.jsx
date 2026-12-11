import { useEffect, useRef, useState } from 'react'

// Pays proposés : indicatif pré-écrit, l'utilisateur ne tape que son numéro.
export const COUNTRIES = [
  { code: 'CI', name: "Côte d'Ivoire", dial: '225', placeholder: '07 07 07 07 07' },
  { code: 'SN', name: 'Sénégal', dial: '221', placeholder: '77 123 45 67' },
  { code: 'BF', name: 'Burkina Faso', dial: '226', placeholder: '70 12 34 56' },
]

const star = (cx, cy, r) => {
  const pts = []
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.4
    const a = (Math.PI / 5) * i - Math.PI / 2
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
}

// Drapeaux dessinés en SVG (les emojis de drapeaux ne s'affichent pas partout)
export function Flag({ code }) {
  return (
    <svg className="flag" viewBox="0 0 30 20" width="26" height="18" aria-hidden="true">
      {code === 'CI' && (
        <>
          <rect width="10" height="20" fill="#F77F00" />
          <rect x="10" width="10" height="20" fill="#FFFFFF" />
          <rect x="20" width="10" height="20" fill="#009E60" />
        </>
      )}
      {code === 'SN' && (
        <>
          <rect width="10" height="20" fill="#00853F" />
          <rect x="10" width="10" height="20" fill="#FDEF42" />
          <rect x="20" width="10" height="20" fill="#E31B23" />
          <polygon points={star(15, 10, 4.2)} fill="#00853F" />
        </>
      )}
      {code === 'BF' && (
        <>
          <rect width="30" height="10" fill="#EF2B2D" />
          <rect y="10" width="30" height="10" fill="#009E49" />
          <polygon points={star(15, 10, 5)} fill="#FCD116" />
        </>
      )}
    </svg>
  )
}

export function countryOf(code) {
  return COUNTRIES.find((c) => c.code === code) || COUNTRIES[0]
}

// Numéro complet au format international (+225…) et numéro local tel que tapé
export function buildPhone(code, typed) {
  const c = countryOf(code)
  const digits = String(typed || '').replace(/\D/g, '')
  const national = c.code === 'CI' ? digits : digits.replace(/^0+/, '')
  return { contact: `+${c.dial}${national}`, local: digits }
}

export default function PhoneField({ country, onCountry, phone, onPhone }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const c = COUNTRIES.find((o) => o.code === country) || null // aucun pays tant que l'utilisateur n'a pas choisi
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => {
      if (box.current && !box.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  return (
    <div className="phone-field" ref={box}>
      <button
        type="button"
        className="phone-country"
        aria-label="Choisir le pays"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {c ? <Flag code={c.code} /> : null}
        <span className="phone-dial">{c ? `+${c.dial}` : 'Pays'}</span>
        <span className="phone-caret" aria-hidden="true">▾</span>
      </button>
      <input
        type="tel"
        name="phone"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={c ? c.placeholder : 'Numéro de téléphone'}
        value={phone}
        onChange={(e) => onPhone(e.target.value)}
      />
      {open && (
        <ul className="phone-menu" role="listbox">
          {COUNTRIES.map((o) => (
            <li key={o.code}>
              <button
                type="button"
                role="option"
                aria-selected={c ? o.code === c.code : false}
                className={c && o.code === c.code ? 'is-active' : ''}
                onClick={() => {
                  onCountry(o.code)
                  setOpen(false)
                }}
              >
                <Flag code={o.code} />
                <span className="phone-menu-name">{o.name}</span>
                <span className="phone-menu-dial">+{o.dial}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
