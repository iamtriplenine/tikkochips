// Notification carrée liquid glass : lien Telegram (même lien que la section Cadeaux) — TIKKO-TGTOAST-V1
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchGiftInfo } from '../api'
import TelegramIcon from './TelegramIcon'
import { CloseIcon } from './icons'

export default function TelegramToast() {
  const [link, setLink] = useState('')
  const [show, setShow] = useState(false)

  useEffect(() => {
    let alive = true
    let hide
    fetchGiftInfo()
      .then((r) => {
        if (!alive || !r?.telegram) return
        setLink(r.telegram)
        setTimeout(() => alive && setShow(true), 400)
        hide = setTimeout(() => alive && setShow(false), 9000)
      })
      .catch(() => {})
    return () => { alive = false; clearTimeout(hide) }
  }, [])

  if (!link) return null
  return createPortal(
    <div className={`tg-toast${show ? ' is-on' : ''}`} role="status">
      <button className="tg-toast-x" onClick={() => setShow(false)} aria-label="Fermer">
        <CloseIcon width={14} height={14} />
      </button>
      <a className="tg-toast-ico" href={link} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir Telegram">
        <TelegramIcon width={28} height={28} />
      </a>
      <p className="tg-toast-txt">Rejoins notre communauté Telegram pour ne pas manquer les nouvelles opportunités.</p>
      <a className="tg-toast-btn" href={link} target="_blank" rel="noopener noreferrer">Rejoindre</a>
    </div>,
    document.body
  )
}
