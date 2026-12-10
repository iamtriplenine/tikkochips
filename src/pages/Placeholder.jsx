export default function Placeholder({ title, children }) {
  return (
    <main className="page placeholder">
      <h1 className="page-title">{title}</h1>
      <div className="glass card">
        <p className="muted">Cette page arrive bientôt.</p>
        {children}
      </div>
    </main>
  )
}
