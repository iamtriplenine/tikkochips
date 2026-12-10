import { HomeIcon, InvestIcon, WalletIcon, UserIcon } from './icons'

const TABS = [
  { id: 'home', label: 'Accueil', Icon: HomeIcon },
  { id: 'invest', label: 'Investir', Icon: InvestIcon, badge: 2 },
  { id: 'wallet', label: 'Portefeuille', Icon: WalletIcon },
  { id: 'profile', label: 'Profil', Icon: UserIcon },
]

// Barre flottante "liquid glass", façon Telegram
export default function BottomNav({ active, onChange }) {
  const index = Math.max(0, TABS.findIndex((t) => t.id === active))

  return (
    <nav className="nav" aria-label="Navigation principale">
      <span className="nav-indicator" style={{ transform: `translateX(${index * 100}%)` }} />
      {TABS.map(({ id, label, Icon, badge }) => (
        <button
          key={id}
          type="button"
          className={`nav-item${id === active ? ' is-active' : ''}`}
          onClick={() => onChange(id)}
          aria-current={id === active ? 'page' : undefined}
        >
          <span className="nav-icon">
            <Icon width={25} height={25} />
            {badge ? <span className="nav-badge">{badge}</span> : null}
          </span>
          <span className="nav-label">{label}</span>
        </button>
      ))}
    </nav>
  )
}
