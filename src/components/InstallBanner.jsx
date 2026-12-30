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
.ib-bars i.now::after{content:'';display:block;height:100%;background:var(--accent);animation:ib-fill 4s linear forwards}
.ib-tabs{display:flex;margin:12px 0;padding:4px;border-radius:999px;background:#0b0b0c}
.ib-tabs button{flex:1;padding:10px;border:0;border-radius:999px;background:none;color:#fff;font-weight:600}
.ib-tabs button.on{background:var(--accent);color:#101011}
.ib-stage{animation:ib-in .45s ease}
.ib-btn{width:100%;margin-top:8px;padding:13px;border:0;border-radius:999px;background:#262628;color:#fff;font-weight:700}
.ib-btn.main{background:var(--accent);color:#101011}
.ib-dot{animation:ib-blink 1s infinite}
@keyframes ib-spin{to{--ib-a:360deg}}
@keyframes ib-jump{0%,55%,100%{transform:none}65%{transform:translateY(-10px) rotate(-10deg) scale(1.08)}78%{transform:scale(1.12,.86)}}
@keyframes ib-wave{70%,100%{transform:scale(1.55);opacity:0}}
@keyframes ib-pop{from{opacity:0;transform:translateY(60px) scale(.85)}}
@keyframes ib-in{from{opacity:0}}
@keyframes ib-fill{from{width:0}to{width:100%}}
@keyframes ib-blink{50%{opacity:.25}}
.ph{position:relative;width:204px;height:404px;margin:0 auto;padding:7px;border-radius:44px;background:linear-gradient(135deg,#d8d8dc,#55555a 20%,#2b2b2e 55%,#8e8e93 85%,#45454a);box-shadow:0 0 0 1px #000,0 24px 40px rgba(0,0,0,.6);text-align:left}
.ph::before{content:'';position:absolute;right:-3px;top:110px;width:3px;height:60px;border-radius:0 3px 3px 0;background:#77777c}
.ph::after{content:'';position:absolute;left:-3px;top:86px;width:3px;height:34px;border-radius:3px 0 0 3px;background:#77777c;box-shadow:0 46px 0 #77777c}
.ph-screen{position:relative;height:100%;overflow:hidden;border:3px solid #000;border-radius:38px;background:#f2f2f7;color:#111;font:500 11px -apple-system,system-ui,sans-serif}
.ph-screen.wall{background:linear-gradient(160deg,#2b1055,#c2378f 55%,#ff9a62);color:#fff}
.ph-status{display:flex;justify-content:space-between;align-items:center;padding:9px 18px 0;font-size:10px;font-weight:700}
.ph-batt{width:18px;height:9px;border-radius:3px;background:currentColor}
.ph-island{position:absolute;top:7px;left:50%;width:58px;height:17px;margin-left:-29px;border-radius:20px;background:#000}
.ph.droid{border-radius:30px}.droid .ph-screen{border-radius:24px}.droid .ph-island{width:11px;height:11px;margin-left:-5px}
.ph-page{display:flex;flex-direction:column;align-items:center;gap:8px;padding:34px 18px}
.ph-page img{width:56px;height:56px;border-radius:14px}.ph-page b{font-size:17px}
.ph-page i{width:100%;height:30px;border-radius:12px;background:#ddd}
.ph-bar{position:absolute;left:0;right:0;bottom:0;padding:8px 12px 18px;background:rgba(250,250,250,.96);border-top:1px solid #ccc}
.droid .ph-bar{top:28px;bottom:auto;display:flex;align-items:center;gap:8px;padding:6px 8px;font-size:18px}
.droid .ph-url{flex:1}
.ph-url{padding:7px;border-radius:10px;background:#e4e4ea;text-align:center;font-size:11px}
.ph-tools{display:flex;justify-content:space-between;align-items:center;margin-top:7px;color:#007aff;font-size:18px}
.ph-hit{display:grid;place-items:center;width:26px;height:26px;border-radius:50%;animation:ph-hit 1.2s infinite}
.ph-sheet{position:absolute;left:0;right:0;bottom:0;padding:14px 10px 24px;border-radius:20px 20px 0 0;background:#e9e9ee;box-shadow:0 -10px 30px rgba(0,0,0,.3);animation:ph-up .6s cubic-bezier(.2,.9,.3,1) both}
.ph-row{display:flex;justify-content:space-between;padding:11px 10px;background:#fff;border-bottom:1px solid #ddd}
.ph-pick{animation:ph-pick .4s 1.8s forwards}
.ph-finger{position:absolute;width:30px;height:30px;border-radius:50%;background:rgba(60,60,67,.35);border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);animation:ph-tap 2s .3s both}
.ph-finger.share{left:calc(50% - 15px);bottom:13px}
.ph-finger.menu{right:3px;top:31px}
.ph-finger.item{left:calc(50% - 15px);bottom:66px;animation-delay:.9s}
.ph-pill{position:absolute;bottom:5px;left:50%;width:70px;height:4px;margin-left:-35px;border-radius:4px;background:currentColor}
.ph-grid,.ph-dock{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 10px;justify-items:center}
.ph-grid{padding:28px 14px 0}
.ph-grid i,.ph-dock i,.ph-app img{width:34px;height:34px;border-radius:9px}
.ph-dock{position:absolute;left:8px;right:8px;bottom:16px;padding:10px 6px;border-radius:24px;background:rgba(255,255,255,.28)}
.ph-app{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:8px;animation:ph-drop 1s .3s cubic-bezier(.2,1.5,.4,1) both}
.ph-app img{box-shadow:0 0 16px #fff}
@keyframes ph-tap{0%{opacity:0;transform:translate(34px,44px)}35%{opacity:1;transform:none}50%{transform:scale(.7)}65%{transform:none}100%{opacity:1}}
@keyframes ph-hit{50%{background:rgba(0,122,255,.25)}}
@keyframes ph-up{from{transform:translateY(100%)}}
@keyframes ph-pick{to{background:#cfe4ff}}
@keyframes ph-drop{from{opacity:0;transform:translateY(-70px) scale(2.4)}}
@media (prefers-reduced-motion:reduce){.ib,.ib *,.ib-back *{animation:none!important}}
`

function Phone({ kind, ios }) {
  const home = kind === 'home'
  return (
    <div className={`ph${ios ? '' : ' droid'}`} role="img" aria-label="Démonstration sur téléphone">
      <div className={`ph-screen${home ? ' wall' : ''}`}>
        <div className="ph-status"><span>9:41</span><span className="ph-batt" /></div>
        <span className="ph-island" />
        {home ? (
          <>
            <div className="ph-grid">
              {['#34c759', '#0a84ff', '#ff9f0a', '#fff', '#5e5ce6', '#ff453a', '#64d2ff'].map((c) => <i key={c} style={{ background: c }} />)}
              <b className="ph-app"><img src="/icon-192.png" alt="" /><small>Tavixx</small></b>
            </div>
            <div className="ph-dock">{['#30d158', '#0a84ff', '#bf5af2', '#ffd60a'].map((c) => <i key={c} style={{ background: c }} />)}</div>
          </>
        ) : (
          <>
            <div className="ph-page"><img src="/icon-192.png" alt="" /><b>Tavixx</b><i /><i /><i /></div>
            <div className="ph-bar">
              {ios ? (
                <>
                  <div className="ph-url">🔒 Tavixx</div>
                  <div className="ph-tools">
                    <span>‹</span><span>›</span>
                    <span className={kind === 'share' ? 'ph-hit' : ''}>
                      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3M8 6.5 12 3l4 3.5M8 10H5v11h14V10h-3" /></svg>
                    </span>
                    <span>▢</span><span>❐</span>
                  </div>
                </>
              ) : (
                <><div className="ph-url">🔒 Tavixx</div><span className={kind === 'menu' ? 'ph-hit' : ''}>⋮</span></>
              )}
            </div>
            {kind === 'item' && (
              <div className="ph-sheet">
                <div className="ph-row">Copier<span>⧉</span></div>
                <div className="ph-row">Ajouter aux favoris<span>☆</span></div>
                <div className="ph-row ph-pick">{ios ? 'Sur l’écran d’accueil' : 'Installer l’application'}<span>⊞</span></div>
                <div className="ph-row">Rechercher<span>⌕</span></div>
              </div>
            )}
          </>
        )}
        {!home && <span className={`ph-finger ${kind}`} />}
        <span className="ph-pill" />
      </div>
    </div>
  )
}

function Guide({ onClose }) {
  const [os, setOs] = useState(/iphone|ipad|ipod/i.test(navigator.userAgent) ? 'ios' : 'android')
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setStep((step + 1) % 3), 4000)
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
          <strong>Tavixx sur ton écran</strong>
          <small>Ouvre-le comme une vraie appli</small>
        </span>
        <span className="ib-plus">Installer</span>
      </button>
      {open && <Guide onClose={() => setOpen(false)} />}
    </>
  )
}
