import { useEffect, useRef } from 'react'
import Orb from '../components/Orb'
import SlideToEnter from '../components/SlideToEnter'
import { ChipIcon } from '../components/icons'
import { BRAND } from '../config'

// Page d'inscription (démo) : aucune vérification, on entre directement.
export default function Signup({ onEnter }) {
  const entered = useRef(false)

  const enter = () => {
    if (entered.current) return
    entered.current = true
    onEnter()
  }

  // Appuyer sur "Entrée" n'importe où fait entrer
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Enter') enter()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <main className="page signup">
      <div className="signup-hero">
        <Orb size={190} inner={66}>
          <span className="logo-mark">
            <ChipIcon width={34} height={34} />
          </span>
        </Orb>
        <h1>{BRAND}</h1>
        <p className="muted">Investis dans le croustillant.</p>
      </div>

      <form className="glass card form" onSubmit={(e) => e.preventDefault()} autoComplete="off">
        <h2>Créer mon compte</h2>
        <label>
          <span>Nom complet</span>
          <input type="text" placeholder="Ex : Awa Traoré" />
        </label>
        <label>
          <span>Téléphone ou e-mail</span>
          <input type="text" placeholder="Ex : awa@mail.com" />
        </label>
        <label>
          <span>Mot de passe</span>
          <input type="password" placeholder="••••••••" />
        </label>
        <SlideToEnter onComplete={enter} />
        <p className="hint">Mode démo : appuie sur Entrée ou glisse pour entrer.</p>
      </form>
    </main>
  )
}
