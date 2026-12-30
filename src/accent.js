// TIKKO-ACCENT-V1 : couleurs au choix
export const ACCENTS = { green: '#c6f83a', pink: '#ff6fb5', violet: '#b57bff', orange: '#ff9f43' }
export const applyAccent = (name) =>
  document.documentElement.style.setProperty('--accent', ACCENTS[name] || ACCENTS.green)
