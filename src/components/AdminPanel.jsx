import { useState } from 'react'
import { adminCheck, adminAddProduct, adminDeleteProduct } from '../api'
import { CloseIcon, ImageIcon, PlusIcon, TrashIcon } from './icons'
import { CURRENCY } from '../config'

const fmt = new Intl.NumberFormat('fr-FR')

// Réduit l'image (700 px max, JPEG) pour qu'elle reste légère en base
function compressImage(file, max = 700) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Lecture de l’image impossible.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Image illisible.'))
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function CodePrompt({ onClose, onSuccess }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await adminCheck(code)
      onSuccess(code)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form className="sheet glass code-sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 className="section-title">Code administrateur</h2>
        <input
          className="field"
          type="password"
          inputMode="numeric"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="••••"
        />
        {error && <p className="admin-error">{error}</p>}
        <button className="btn-primary" disabled={busy || !code}>
          {busy ? 'Vérification…' : 'Valider'}
        </button>
      </form>
    </div>
  )
}

export default function AdminPanel({ code, products, onChange, onClose }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [image, setImage] = useState('')
  const [flavor, setFlavor] = useState('')
  const [expiry, setExpiry] = useState('')
  const [origin, setOrigin] = useState('')
  const [maxPerUser, setMaxPerUser] = useState('1')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setImage(await compressImage(file))
    } catch (err) {
      setError(err.message)
    }
  }

  const add = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { product } = await adminAddProduct(code, { name, price, image, flavor, expiry, origin, maxPerUser })
      onChange([product, ...products])
      setName('')
      setPrice('')
      setImage('')
      setFlavor('')
      setExpiry('')
      setOrigin('')
      setMaxPerUser('1')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    try {
      await adminDeleteProduct(code, id)
      onChange(products.filter((p) => p.id !== id))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="sheet-backdrop">
      <div className="sheet glass admin-sheet">
        <div className="admin-head">
          <h2 className="section-title">Panel administrateur</h2>
          <button type="button" className="icon-btn" aria-label="Fermer" onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </button>
        </div>

        <form className="admin-form" onSubmit={add}>
          <label className="admin-photo">
            {image ? <img src={image} alt="" /> : <ImageIcon width={34} height={34} />}
            <span className="muted small">{image ? 'Changer la photo' : 'Ajouter une photo'}</span>
            <input type="file" accept="image/*" hidden onChange={pick} />
          </label>
          <input className="field" placeholder="Nom du produit" value={name} onChange={(e) => setName(e.target.value)} />
          <input
            className="field"
            placeholder={`Prix (${CURRENCY.trim()})`}
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
          />
          <input className="field" placeholder="Saveur" value={flavor} onChange={(e) => setFlavor(e.target.value)} />
          <label className="admin-label">
            <span className="muted small">Date de péremption</span>
            <input className="field" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
          </label>
          <input className="field" placeholder="Pays d’origine" value={origin} onChange={(e) => setOrigin(e.target.value)} />
          <label className="admin-label">
            <span className="muted small">Limite d’achat par personne</span>
            <input
              className="field"
              inputMode="numeric"
              value={maxPerUser}
              onChange={(e) => setMaxPerUser(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          {error && <p className="admin-error">{error}</p>}
          <button className="btn-primary" disabled={busy || !name || !price || !image || !flavor || !expiry || !origin}>
            <PlusIcon width={18} height={18} /> {busy ? 'Ajout…' : 'Ajouter le produit'}
          </button>
        </form>

        <div className="admin-list">
          {products.map((p) => (
            <div className="admin-item" key={p.id}>
              <img src={p.image} alt="" />
              <span className="row-text">
                <strong>{p.name}</strong>
                <span className="muted small">
                  {fmt.format(p.price)}
                  {CURRENCY}
                </span>
              </span>
              <button type="button" className="icon-btn" aria-label="Supprimer" onClick={() => remove(p.id)}>
                <TrashIcon width={18} height={18} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
