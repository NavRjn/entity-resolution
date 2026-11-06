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

/** Fetch-on-mount hook: { data, error, loading }. Refetches when `path` changes. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  useEffect(() => {
    let live = true
    setState((s) => ({ ...s, loading: true, error: null }))
    getJSON(path)
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((error) => live && setState({ data: null, error, loading: false }))
    return () => {
      live = false
    }
  }, [path])
  return state
}
