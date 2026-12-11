import { useEffect, useState } from 'react'
import { fetchTeam } from '../api'
import { CopyIcon, ShareIcon, TeamIcon } from '../components/icons'
import { BRAND, CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')

// Textes des 3 niveaux
const LEVELS = [
  { title: 'Tes filleuls directs', text: 'Les personnes qui s’inscrivent avec ton lien.' },
  { title: 'Les filleuls de tes filleuls', text: 'Les personnes invitées par ton niveau 1.' },
  { title: 'Un cran plus loin', text: 'Les personnes invitées par ton niveau 2.' },
]
const EXAMPLE = 10000 // dépôt pris en exemple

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
  const levels = [1, 2, 3].map((n) => {
    const l = data?.levels?.find((x) => x.level === n)
    return { level: n, rate: Number(l?.rate ?? (n === 1 ? data?.commissionRate ?? 30 : 0)), count: l?.count ?? 0, reward: l?.reward ?? 0 }
  })
  const totalPeople = levels.reduce((s, l) => s + l.count, 0)
  const totalReward = levels.reduce((s, l) => s + l.reward, 0)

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

      {/* 1. Le lien */}
      <section className="glass card ref-card">
        <p className="muted small">Ton lien de parrainage</p>
        <p className="ref-link">{link || '…'}</p>
        <p className="muted small">
          Ton filleul reçoit {fmt.format(data?.bonus ?? 600)}{CURRENCY} à l’inscription.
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

      {/* 2. Les 3 niveaux */}
      <section className="list">
        <h2 className="section-title">Tes 3 niveaux de gains</h2>
        <p className="muted small tm-intro">
          Quand une personne de ton équipe fait son <strong>premier dépôt validé</strong>, tu reçois un pourcentage de ce dépôt,
          directement sur ton solde réel.
        </p>

        <div className="tm-chain" aria-hidden="true">
          <div className="tm-node"><span className="tm-dot tm-l0">Toi</span></div>
          <span className="tm-arrow">›</span>
          {levels.map((l, i) => (
            <div className="tm-node" key={l.level}>
              <span className={`tm-dot tm-l${l.level}`}>{l.rate}%</span>
              <span className="muted">Niv. {l.level}</span>
              {i < 2 && <span className="tm-arrow tm-arrow-abs">›</span>}
            </div>
          ))}
        </div>

        <div className="tm-levels">
          {levels.map((l) => (
            <article className={`tm-card tm-l${l.level}`} key={l.level}>
              <div className="tm-pct">
                <strong>{l.rate}%</strong>
                <span>Niveau {l.level}</span>
              </div>
              <div className="tm-body">
                <strong>{LEVELS[l.level - 1].title}</strong>
                <span className="muted small">{LEVELS[l.level - 1].text}</span>
                <div className="tm-stats">
                  <span>{l.count} personne{l.count > 1 ? 's' : ''}</span>
                  <span className={l.reward > 0 ? 'tm-gain' : 'muted'}>
                    {l.reward > 0 ? `+${fmt.format(l.reward)} ${CURRENCY}` : 'Aucun gain pour l’instant'}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="tm-example">
          <strong>Exemple : un premier dépôt de {fmt.format(EXAMPLE)}{CURRENCY}</strong>
          <ul>
            {levels.map((l) => (
              <li key={l.level}>
                <span>Niveau {l.level} ({l.rate}%)</span>
                <strong>+{fmt.format(Math.floor((EXAMPLE * l.rate) / 100))}{CURRENCY}</strong>
              </li>
            ))}
          </ul>
        </div>

        <div className="tm-total">
          <span>
            <span className="muted small">Ton équipe</span>
            <strong>{totalPeople} personne{totalPeople > 1 ? 's' : ''}</strong>
          </span>
          <span>
            <span className="muted small">Total gagné</span>
            <strong className="tm-gain">+{fmt.format(totalReward)}{CURRENCY}</strong>
          </span>
        </div>
      </section>

      {/* 3. Les filleuls directs */}
      <section className="list">
        <h2 className="section-title">Mes filleuls directs ({data?.members.length ?? 0})</h2>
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
