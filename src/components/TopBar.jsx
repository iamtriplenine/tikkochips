// TIKKO-TOPBAR-V1 : même en-tête « retour » partout
import './TopBar.css'

export default function TopBar({ title, onBack, children }) {
  return (
    <header className="tb">
      <button type="button" className="tb-back" aria-label="Retour" onClick={onBack}>←</button>
      <h2>{title}</h2>
      {children}
    </header>
  )
}
