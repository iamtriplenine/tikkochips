import { useEffect, useState } from 'react'
import { fetchTeam } from '../api'
import { CopyIcon, ShareIcon, TeamIcon } from '../components/icons'
import { BRAND, CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')
const date = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

export default function Team({ token }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetchTeam(token)
      .then(setData)
      .catch((e) => setError(e.message))
  }, [token])

  const link = data?.refCode ? `${window.location.origin}/?ref=${data.refCode}` : ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      /* copie impossible : le lien reste sélectionnable */
    }
  }

  const share = async () => {
    const text = `Rejoins ${BRAND} avec mon lien et reçois ${fmt.format(data.bonus)}${CURRENCY} de bonus :`
    if (navigator.share) {
      navigator.share({ title: BRAND, text, url: link }).catch(() => {})
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`, '_blank')
    }
  }

  return (
    <main className="page team">
      <header className="topbar">
        <h1 className="topbar-name">Équipe</h1>
      </header>

      {error && <p className="admin-error">{error}</p>}

      <section className="glass card ref-card">
        <p className="muted small">Ton lien de parrainage</p>
        <p className="ref-link">{link || '…'}</p>
        <p className="muted small">
          Ton filleul reçoit {fmt.format(data?.bonus ?? 600)}{CURRENCY} à l’inscription.
          Tu gagnes aussi {data?.commissionRate ?? 30}% de son premier dépôt validé,
          directement sur ton solde réel.
        </p>
        <div className="ref-actions">
          <button type="button" className="btn-primary" onClick={copy} disabled={!link}>
            <CopyIcon width={18} height={18} /> {copied ? 'Copié' : 'Copier'}
          </button>
          <button type="button" className="btn-primary btn-ghost" onClick={share} disabled={!link}>
            <ShareIcon width={18} height={18} /> Partager
          </button>
        </div>
      </section>

      <section className="list">
        <h2 className="section-title">Mes filleuls ({data?.members.length ?? 0})</h2>
        {data && data.members.length === 0 && <p className="muted small">Personne ne s’est encore inscrit avec ton lien.</p>}
        {data?.members.map((m) => (
          <div className="row" key={m.id}>
            <span className="tile tile-red">
              <TeamIcon width={22} height={22} />
            </span>
            <span className="row-text">
              <strong>{m.name}</strong>
              <span className="muted small">{m.contact}</span>
            </span>
            <span className="team-referral-earning" style={{ color: m.referralReward > 0 ? '#39d98a' : 'var(--muted)', fontWeight: 800, whiteSpace: 'nowrap' }}>
              {m.referralReward > 0 ? `+${fmt.format(m.referralReward)} ${CURRENCY}` : 'En attente du 1er dépôt'}
            </span>
          </div>
        ))}
      </section>
    </main>
  )
}
