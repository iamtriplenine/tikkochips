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
.ib{display:block;width:100%;padding:0;border:0;background:none;cursor:pointer;margin:4px 0}
.ib svg{display:block;width:100%;height:auto;border-radius:14px}
.ib-back{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:1000;display:flex;align-items:flex-end;justify-content:center}
.ib-sheet{width:100%;max-width:420px;max-height:92vh;overflow:auto;background:#15151d;color:#fff;border-radius:20px 20px 0 0;padding:16px;text-align:center}
.ib-tabs{display:flex;gap:8px;margin:10px 0}
.ib-tabs button,.ib-btn{flex:1;padding:10px;border-radius:10px;border:1px solid #444;background:none;color:#fff;font-weight:600}
.ib-tabs button.on,.ib-btn.main{background:#f5b301;border-color:#f5b301;color:#111}
.ib-btn{width:100%;margin-top:8px}
.ib-dot{animation:ib 1s infinite}
@keyframes ib{50%{opacity:.25}}
`

function Phone({ kind, ios }) {
  return (
    <svg viewBox="0 0 160 220" width="150" role="img" aria-label="Démonstration">
      <rect x="10" y="4" width="140" height="212" rx="20" fill="#0b0b10" stroke="#555" strokeWidth="3" />
      {kind === 'home' ? (
        <>
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={28 + (i % 3) * 38} y={30 + Math.floor(i / 3) * 42} width="28" height="28" rx="7" fill="#2c2c38" />)}
          <g className="ib-dot"><rect x="104" y="72" width="28" height="28" rx="7" fill="#f5b301" /><text x="118" y="92" fontSize="18" textAnchor="middle" fontWeight="700" fill="#111">T</text></g>
          <text x="118" y="112" fontSize="9" textAnchor="middle" fill="#fff">Tikko</text>
        </>
      ) : (
        <>
          <rect x="18" y={ios ? 188 : 16} width="124" height="18" rx="9" fill="#2c2c38" />
          <text x="30" y={ios ? 200 : 28} fontSize="8" fill="#bbb">tikkochips.site</text>
          {kind === 'menu' && <g className="ib-dot"><circle cx="131" cy="25" r="11" fill="#f5b301" /><text x="131" y="30" fontSize="15" textAnchor="middle" fill="#111">⋮</text></g>}
          {kind === 'share' && <g className="ib-dot"><circle cx="129" cy="197" r="12" fill="#f5b301" /><path d="M129 201v-11m-4 3l4-4 4 4m-9 3v5h10v-5" stroke="#111" strokeWidth="1.8" fill="none" /></g>}
          {kind === 'item' && (
            <>
              <rect x="28" y="60" width="104" height="100" rx="10" fill="#22222c" />
              <rect x="36" y="70" width="70" height="7" rx="3" fill="#555" />
              <rect x="36" y="88" width="82" height="7" rx="3" fill="#555" />
              <g className="ib-dot"><rect x="32" y="104" width="96" height="22" rx="6" fill="#f5b301" /><text x="80" y="118" fontSize="8" textAnchor="middle" fontWeight="700" fill="#111">＋ Écran d’accueil</text></g>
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
        <strong>Installer l’application</strong>
        <div className="ib-tabs">
          {[['android', 'Android'], ['ios', 'iPhone']].map(([k, n]) => (
            <button type="button" key={k} className={os === k ? 'on' : ''} onClick={() => { setOs(k); setStep(0) }}>{n}</button>
          ))}
        </div>
        <Phone kind={kind} ios={os === 'ios'} />
        <p><strong>{step + 1}/3.</strong> {label}</p>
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
      <button type="button" className="ib" aria-label="Comment installer l’application" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 360 76" aria-hidden="true">
          <defs><linearGradient id="ibg" x1="0" x2="1"><stop offset="0" stopColor="#ffcf3f" /><stop offset="1" stopColor="#ff8a1f" /></linearGradient></defs>
          <rect width="360" height="76" fill="url(#ibg)" />
          <rect x="18" y="9" width="34" height="58" rx="7" fill="#15151d" />
          <rect x="22" y="15" width="26" height="44" rx="3" fill="#fff" />
          <path d="M35 24v20m-7-7l7 8 7-8M28 51h14" stroke="#ff8a1f" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <text x="66" y="33" fontSize="17" fontWeight="800" fill="#15151d">Installez l’application</text>
          <text x="66" y="54" fontSize="12.5" fill="#15151d">Sur votre écran d’accueil. Voir comment</text>
          <circle cx="334" cy="38" r="14" fill="#15151d" />
          <path d="M330 31l8 7-8 7" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      </button>
      {open && <Guide onClose={() => setOpen(false)} />}
    </>
  )
}
