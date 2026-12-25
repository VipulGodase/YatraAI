// Production requests stay on the frontend origin. Vercel forwards them to Render.
export const apiBase = import.meta.env.DEV
  ? 'http://' + window.location.hostname + ':8000'
  : ''
