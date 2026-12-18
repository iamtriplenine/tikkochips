// Outils image partages par l'assistance (utilisateur + admin) — TIKKO-SUPPORTIMG-V1
import { CameraIcon } from './icons'

// Reduit l'image (900 px max, JPEG) pour qu'elle reste legere
export function compressImage(file, max = 900) {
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

export function AttachImage({ image, onChange, onError }) {
  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onChange(await compressImage(file))
    } catch (err) {
      onError?.(err.message)
    }
  }
  return (
    <div className="sp-attach-row">
      <label className="sp-attach">
        <CameraIcon width={18} height={18} /> {image ? 'Changer l’image' : 'Joindre une image'}
        <input type="file" accept="image/*" hidden onChange={pick} />
      </label>
      {image && (
        <span className="sp-preview">
          <img src={image} alt="" />
          <button type="button" aria-label="Retirer l’image" onClick={() => onChange('')}>×</button>
        </span>
      )}
    </div>
  )
}
