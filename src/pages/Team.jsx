import { useEffect, useState } from 'react'
import { fetchTeam } from '../api'
import { CopyIcon, ShareIcon } from '../components/icons'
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

      <section className="tm2-hero">
        <span>Total gagné</span>
        <strong>{fmt.format(totalReward)}<small>{CURRENCY}</small></strong>
        <span>{totalPeople} personne{totalPeople > 1 ? 's' : ''} dans ton équipe</span>
      </section>

      <section className="tm2-link">
        <p>{link || '…'}</p>
        <button type="button" onClick={copy} disabled={!link} aria-label="Copier le lien"><CopyIcon width={18} height={18} />{copied ? 'Copié' : 'Copier'}</button>
        <button type="button" onClick={share} disabled={!link} aria-label="Partager le lien"><ShareIcon width={18} height={18} />Partager</button>
      </section>
      <p className="muted small">Ton filleul reçoit {fmt.format(data?.bonus ?? 600)}{CURRENCY} à l’inscription. Tu touches un pourcentage de son premier dépôt validé.</p>

      <section className="tm2-levels">
        {levels.map((l) => (
          <article key={l.level}>
            <b>{l.rate}%</b>
            <span>Niveau {l.level}</span>
            <strong>{l.count}</strong>
            <em>+{fmt.format(l.reward)}</em>
          </article>
        ))}
      </section>

      <h2 className="section-title">Filleuls directs ({data?.members.length ?? 0})</h2>
      {data && data.members.length === 0 && <p className="muted small">Personne ne s’est encore inscrit avec ton lien.</p>}
      <section className="tm2-members">
        {data?.members.map((m) => (
          <div key={m.id}>
            <i style={{ flex: 'none', overflow: 'hidden' }}>{m.avatar ? <img src={m.avatar} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : String(m.name || '?').charAt(0).toUpperCase()}</i>
            <p><strong>{m.name}</strong><span>{m.contact}</span></p>
            <em>{m.referralReward > 0 ? `+${fmt.format(m.referralReward)}` : 'En attente'}</em>
          </div>
        ))}
      </section>
    </main>
  )
}
