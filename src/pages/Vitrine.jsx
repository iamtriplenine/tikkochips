// TIKKO-VITRINE-V1 : mur des preuves de retrait
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchPosts, publishPost, deletePost, getToken } from '../api'
import { CheckIcon, CloseIcon } from '../components/icons'
import { BRAND, CURRENCY } from '../config'
import './Vitrine.css'

// L'ordre compte : le serveur n'enregistre que le numéro du texte
const TEXTS = [
  'Merci, j’ai bien reçu mon retrait ! 🎉',
  'Paiement reçu sur Wave, rapide et sans souci ✅',
  'Encore un retrait validé, merci à l’équipe 🙏',
  'C’est payé ! Je continue 💪',
  'Mon argent est arrivé, je suis content(e) 😊',
]
const fmt = new Intl.NumberFormat('fr-FR')
const dateFr = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// La « capture » : dessinée par l'application à partir des vraies données
function ProofCard({ amount, date, reference }) {
  return (
    <div className="vt-proof">
      <span className="vt-brand">{BRAND}</span>
      <i><CheckIcon width={26} height={26} /></i>
      <strong>{fmt.format(amount)} {CURRENCY}</strong>
      <span>Retrait Wave validé</span>
      <small>{dateFr.format(new Date(date))} · N° {reference}</small>
    </div>
  )
}

export function PublishProof({ withdrawal: w, onClose, onDone }) {
  const [textId, setTextId] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const send = async () => {
    setBusy(true)
    setError('')
    try {
      await publishPost(getToken(), { withdrawalId: w.id, textId })
      onDone()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return createPortal(
    <div className="vt-screen">
      <header>
        <h2>Publier la preuve</h2>
        <button type="button" className="vt-x" onClick={onClose} aria-label="Fermer"><CloseIcon width={16} height={16} /></button>
      </header>
      <ProofCard amount={w.net ?? w.amount} date={w.processed_at || w.created_at} reference={w.id} />
      {TEXTS.map((t, i) => (
        <button type="button" key={t} className={`vt-text${textId === i ? ' is-on' : ''}`} onClick={() => setTextId(i)}>{t}</button>
      ))}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="vt-main" disabled={busy} onClick={send}>{busy ? 'Publication…' : 'Publier'}</button>
    </div>,
    document.body
  )
}

export default function Vitrine({ onClose }) {
  const [posts, setPosts] = useState([])
  const [busy, setBusy] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const load = async (before) => {
    setBusy(true)
    setError('')
    try {
      const r = await fetchPosts(getToken(), before)
      setPosts((list) => (before ? [...list, ...r.posts] : r.posts))
      setMore(r.posts.length === 20)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  useEffect(() => { load() }, [])
  const remove = async (id) => {
    if (!window.confirm('Supprimer cette publication ?')) return
    try {
      await deletePost(getToken(), id)
      setPosts((list) => list.filter((p) => p.id !== id))
    } catch (e) {
      setError(e.message)
    }
  }
  return createPortal(
    <div className="vt-screen">
      <header>
        <h2>Vitrine</h2>
        <button type="button" className="vt-x" onClick={onClose} aria-label="Fermer"><CloseIcon width={16} height={16} /></button>
      </header>
      {posts.map((p) => (
        <article key={p.id}>
          <div className="vt-who">
            {p.avatar ? <img src={p.avatar} alt="" /> : <b>{p.name?.[0]?.toUpperCase()}</b>}
            <p><strong>{p.name}</strong><small>{dateFr.format(new Date(p.createdAt))}</small></p>
            {p.canDelete && <button type="button" onClick={() => remove(p.id)}>Supprimer</button>}
          </div>
          <p>{TEXTS[p.textId]}</p>
          <ProofCard amount={p.amount} date={p.paidAt} reference={p.ref} />
        </article>
      ))}
      {busy && <p className="vt-note">Chargement…</p>}
      {error && <p className="vt-note" role="alert">{error}</p>}
      {!busy && !error && !posts.length && <p className="vt-note">Aucune preuve publiée pour le moment.</p>}
      {more && !busy && <button type="button" className="vt-main" onClick={() => load(posts[posts.length - 1].id)}>Voir plus</button>}
    </div>,
    document.body
  )
}
