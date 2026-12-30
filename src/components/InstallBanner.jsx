import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

let installEvent = null
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e })

const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

const STEPS = {
  android: [
    ['Touchez les 3 points ⋮ en haut à droite', 'menu'],
    ['Choisissez « Ajouter à l’écran d’accueil » ou « Installer l’application »', 'item'],
    ['Confirmez : l’icône apparaît sur votre téléphone', 'home'],
  ],
  ios: [
    ['Dans Safari, touchez le bouton Partager (s’il est caché, touchez d’abord •••)', 'share'],
    ['Faites défiler et choisissez « Sur l’écran d’accueil »', 'item'],
    ['Touchez « Ajouter » : l’icône apparaît sur votre téléphone', 'home'],
  ],
}

const CSS = `
@property --ib-a{syntax:'<angle>';initial-value:0deg;inherits:false}
.ib{position:relative;display:flex;align-items:center;gap:14px;width:100%;margin:8px 0;padding:14px;border:2px solid transparent;border-radius:28px;cursor:pointer;text-align:left;color:#fff;font-family:var(--font);background:linear-gradient(#1a1a1b,#1a1a1b) padding-box,conic-gradient(from var(--ib-a),transparent 55%,var(--accent),transparent) border-box;animation:ib-spin 2.8s linear infinite}
.ib-icon{position:relative;flex:none;width:52px;height:52px;display:grid;place-items:center;border-radius:16px;background:var(--accent);color:#101011;font-weight:800;font-size:26px;animation:ib-jump 2.4s cubic-bezier(.3,1.6,.5,1) infinite}
.ib-icon::after{content:'';position:absolute;inset:0;border:2px solid var(--accent);border-radius:inherit;animation:ib-wave 2.4s ease-out infinite}
.ib-text{flex:1;display:flex;flex-direction:column}
.ib-text small{color:#8b8b90}
.ib-plus{flex:none;padding:9px 14px;border-radius:999px;background:#fff;color:#101011;font-weight:700;font-size:13px}
.ib-back{position:fixed;inset:0;background:rgba(0,0,0,.75);backdrop-filter:blur(8px);z-index:9500;display:flex;align-items:center;justify-content:center;padding:14px}
.ib-sheet{width:100%;max-width:400px;max-height:92vh;overflow:auto;background:#161617;color:#fff;border-radius:32px;padding:18px;text-align:center;animation:ib-pop .5s cubic-bezier(.2,1.4,.4,1)}
.ib-bars{display:flex;gap:6px;margin-bottom:14px}
.ib-bars i{flex:1;height:4px;border-radius:4px;background:#333;overflow:hidden}
.ib-bars i.past{background:var(--accent)}
.ib-bars i.now::after{content:'';display:block;height:100%;background:var(--accent);animation:ib-fill 3.5s linear forwards}
.ib-tabs{display:flex;margin:12px 0;padding:4px;border-radius:999px;background:#0b0b0c}
.ib-tabs button{flex:1;padding:10px;border:0;border-radius:999px;background:none;color:#fff;font-weight:600}
.ib-tabs button.on{background:var(--accent);color:#101011}
.ib-stage{animation:ib-flip .55s ease}
.ib-btn{width:100%;margin-top:8px;padding:13px;border:0;border-radius:999px;background:#262628;color:#fff;font-weight:700}
.ib-btn.main{background:var(--accent);color:#101011}
.ib-dot{animation:ib-blink 1s infinite}
@keyframes ib-spin{to{--ib-a:360deg}}
@keyframes ib-jump{0%,55%,100%{transform:none}65%{transform:translateY(-10px) rotate(-10deg) scale(1.08)}78%{transform:scale(1.12,.86)}}
@keyframes ib-wave{70%,100%{transform:scale(1.55);opacity:0}}
@keyframes ib-pop{from{opacity:0;transform:translateY(60px) scale(.85)}}
@keyframes ib-flip{from{opacity:0;transform:perspective(600px) rotateY(70deg)}}
@keyframes ib-fill{from{width:0}to{width:100%}}
@keyframes ib-blink{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.ib,.ib *,.ib-back *{animation:none!important}}
`

function Phone({ kind, ios }) {
  return (
    <svg viewBox="0 0 160 220" width="150" role="img" aria-label="Démonstration">
      <rect x="10" y="4" width="140" height="212" rx="20" fill="#050406" stroke="#555" strokeWidth="3" />
      {kind === 'home' ? (
        <>
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={28 + (i % 3) * 38} y={30 + Math.floor(i / 3) * 42} width="28" height="28" rx="7" fill="#2c2c38" />)}
          <g className="ib-dot"><rect x="104" y="72" width="28" height="28" rx="7" fill="var(--accent)" /><text x="118" y="92" fontSize="18" textAnchor="middle" fontWeight="700" fill="#111">T</text></g>
          <text x="118" y="112" fontSize="9" textAnchor="middle" fill="#fff">Tikko</text>
        </>
      ) : (
        <>
          <rect x="18" y={ios ? 188 : 16} width="124" height="18" rx="9" fill="#2c2c38" />
          <text x="30" y={ios ? 200 : 28} fontSize="8" fill="#bbb">tikkochips.site</text>
          {kind === 'menu' && <g className="ib-dot"><circle cx="131" cy="25" r="11" fill="var(--accent)" /><text x="131" y="30" fontSize="15" textAnchor="middle" fill="#111">⋮</text></g>}
          {kind === 'share' && <g className="ib-dot"><circle cx="129" cy="197" r="12" fill="var(--accent)" /><path d="M129 201v-11m-4 3l4-4 4 4m-9 3v5h10v-5" stroke="#111" strokeWidth="1.8" fill="none" /></g>}
          {kind === 'item' && (
            <>
              <rect x="28" y="60" width="104" height="100" rx="10" fill="#22222c" />
              <rect x="36" y="70" width="70" height="7" rx="3" fill="#555" />
              <rect x="36" y="88" width="82" height="7" rx="3" fill="#555" />
              <g className="ib-dot"><rect x="32" y="104" width="96" height="22" rx="6" fill="var(--accent)" /><text x="80" y="118" fontSize="8" textAnchor="middle" fontWeight="700" fill="#111">＋ Écran d’accueil</text></g>
              <rect x="36" y="138" width="62" height="7" rx="3" fill="#555" />
            </>
          )}
        </>
      )}
    </svg>
  )
}

function Guide({ onClose }) {
  const [os, setOs] = useState(/iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : 'android')
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setStep((step + 1) % 3), 3500)
    return () => clearTimeout(t)
  }, [step, os])

  const [label, kind] = STEPS[os][step]
  return createPortal(
    <div className="ib-back" onClick={onClose}>
      <div className="ib-sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="ib-bars">{[0, 1, 2].map((i) => <i key={`${os}${step}${i}`} className={i < step ? 'past' : i === step ? 'now' : ''} />)}</div>
        <strong>Installer l’application</strong>
        <div className="ib-tabs">
          {[['android', 'Android'], ['ios', 'iPhone']].map(([k, n]) => (
            <button type="button" key={k} className={os === k ? 'on' : ''} onClick={() => { setOs(k); setStep(0) }}>{n}</button>
          ))}
        </div>
        <div className="ib-stage" key={`${os}${step}`}>
          <Phone kind={kind} ios={os === 'ios'} />
          <p><strong>{step + 1}/3.</strong> {label}</p>
        </div>
        {os === 'android' && installEvent && (
          <button type="button" className="ib-btn main" onClick={async () => { installEvent.prompt(); await installEvent.userChoice; installEvent = null; onClose() }}>Installer maintenant</button>
        )}
        <button type="button" className="ib-btn" onClick={onClose}>Fermer</button>
      </div>
    </div>,
    document.body,
  )
}

export default function InstallBanner() {
  const [open, setOpen] = useState(false)
  if (installed()) return null
  return (
    <>
      <style>{CSS}</style>
      <button type="button" className="ib" onClick={() => setOpen(true)}>
        <span className="ib-icon" aria-hidden="true"><img src="/icon-192.png" alt="" style={{ width: '100%', height: '100%', borderRadius: 'inherit' }} /></span>
        <span className="ib-text">
          <strong>Tikko sur ton écran</strong>
          <small>Ouvre-le comme une vraie appli</small>
        </span>
        <span className="ib-plus">Installer</span>
      </button>
      {open && <Guide onClose={() => setOpen(false)} />}
    </>
  )
}
