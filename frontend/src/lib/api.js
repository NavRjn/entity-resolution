import { useEffect, useState } from "react"

export const API = "http://localhost:8000"

export async function getJSON(path) {
  const r = await fetch(`${API}${path}`)
  if (!r.ok) {
    const detail = await r.json().catch(() => ({}))
    throw new Error(detail.detail || `Request failed (${r.status})`)
  }
  return r.json()
}

/** Fetch-on-mount hook: { data, error, loading }. A null path skips the request. Refetches when `path` changes (a stale result is never shown for a new path). */
export function useApi(path) {
  const [result, setResult] = useState({ path: null, data: null, error: null })
  useEffect(() => {
    if (!path) return
    let live = true
    getJSON(path)
      .then((data) => live && setResult({ path, data, error: null }))
      .catch((error) => live && setResult({ path, data: null, error }))
    return () => {
      live = false
    }
  }, [path])
  const ready = !path || result.path === path
  return { data: path && ready ? result.data : null, error: path && ready ? result.error : null, loading: !ready }
}
