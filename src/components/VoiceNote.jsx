// TIKKO-VOICE-V1 : enregistrement d'un message vocal (90 secondes maximum)
import { useEffect, useRef, useState } from 'react'

const MAX = 90

const Mic = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </svg>
)

export default function VoiceNote({ audio, onChange, onError }) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const rec = useRef(null)
  const timer = useRef(null)
  const cancelled = useRef(false)
  const alive = useRef(true)
  const starting = useRef(false)

  const stop = (cancel) => {
    cancelled.current = cancel
    clearInterval(timer.current)
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }

  // fermeture de la fenetre : on coupe le micro
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false; stop(true) }
  }, [])

  const start = async () => {
    if (starting.current) return
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return onError?.('Vocal non pris en charge sur ce navigateur.')
    starting.current = true
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop())
      const chunks = []
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 32000 })
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        if (!alive.current) return
        setRecording(false)
        if (cancelled.current || !chunks.length) return
        const reader = new FileReader()
        reader.onload = () => onChange(reader.result)
        reader.readAsDataURL(new Blob(chunks, { type: r.mimeType || chunks[0].type }))
      }
      rec.current = r
      cancelled.current = false
      r.start()
      setRecording(true)
      setSeconds(0)
      const begin = Date.now()
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - begin) / 1000)
        setSeconds(s)
        if (s >= MAX) stop(false)
      }, 500)
    } catch {
      onError?.('Micro refusé. Autorise le micro pour envoyer un vocal.')
    } finally {
      starting.current = false
    }
  }

  return (
    <div className="sp-voice">
      {recording ? (
        <>
          <span className="sp-rec">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
          <button type="button" className="sp-attach" onClick={() => stop(false)}>Terminer</button>
          <button type="button" className="sp-attach" onClick={() => stop(true)}>Annuler</button>
        </>
      ) : (
        <button type="button" className="sp-attach" onClick={start}><Mic /> {audio ? 'Refaire le vocal' : 'Message vocal'}</button>
      )}
      {audio && !recording && (
        <>
          <audio controls src={audio} />
          <button type="button" className="sp-attach" onClick={() => onChange('')}>Retirer</button>
        </>
      )}
    </div>
  )
}
