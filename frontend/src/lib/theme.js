import { useCallback, useEffect, useState } from "react"

const KEY = "er-theme"

function stored() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** "light" | "dark". Defaults to light (the primary design); an explicit choice is remembered per browser. */
export function useTheme() {
  const [theme, setTheme] = useState(() => (stored() === "dark" ? "dark" : "light"))

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark")
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      /* storage unavailable: the choice just won't persist */
    }
  }, [theme])

  const toggle = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), [])
  return [theme, toggle]
}
