import { useEffect, useState } from "react"
import { Link, NavLink, useLocation } from "react-router-dom"
import { ChevronRight, Command, Home, ListChecks, Moon, Plus, Scale, Sun, Upload } from "lucide-react"

import CommandPalette from "@/components/CommandPalette"
import { STATIC } from "@/lib/api"
import { useTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

const NAV = [
  { to: "/", label: "Overview", icon: Home, end: true },
  { to: "/runs", label: "Runs", icon: ListChecks },
  !STATIC && { to: "/uploads", label: "Uploads", icon: Upload, end: true },
].filter(Boolean)

const VIEW_LABEL = { relationships: "Relationships", document: "Document", graph: "Graph", replay: "Replay" }

function crumbs(pathname) {
  const parts = pathname.split("/").filter(Boolean)
  if (parts[0] === "runs" && parts[1] === "compare") return [{ label: "Runs", to: "/runs" }, { label: "Compare" }]
  if (parts[0] === "runs" && parts[1] && parts[1] !== "creating") {
    const out = [{ label: "Runs", to: "/runs" }, { label: parts[1], to: `/runs/${parts[1]}`, mono: true }]
    out.push({ label: VIEW_LABEL[parts[2]] || "Entities" })
    return out
  }
  if (parts[0] === "runs") return [{ label: "Runs", to: "/runs" }, { label: parts[1] === "creating" ? "New run" : "" }].filter((c) => c.label)
  if (parts[0] === "uploads") return [{ label: "Uploads", to: "/uploads" }, ...(parts[1] === "new" ? [{ label: "New analysis" }] : [])]
  return [{ label: "Overview" }]
}

export default function AppShell({ children }) {
  const { pathname } = useLocation()
  const [theme, toggleTheme] = useTheme()
  const [paletteOpen, setPaletteOpen] = useState(false)

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const trail = crumbs(pathname)

  return (
    <div className="flex h-screen bg-background text-foreground">
      <aside className="hidden w-56 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground md:flex">
        <Link to="/" className="flex items-center gap-2.5 px-4 py-4">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Scale className="size-4" />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight">Entity Resolution</span>
            <span className="block text-[11px] text-muted-foreground">Legal document analysis</span>
          </span>
        </Link>

        {!STATIC && (
          <div className="px-3">
            <Link
              to="/uploads/new"
              className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              <Plus className="size-4" /> New analysis
            </Link>
          </div>
        )}

        <nav className="mt-4 flex flex-col gap-0.5 px-3" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  isActive && "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto space-y-1 border-t p-3">
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex w-full items-center gap-2 rounded-lg border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition hover:text-foreground"
          >
            <Command className="size-3.5" /> Quick switcher
            <kbd className="ml-auto rounded border px-1 text-[10px]">Ctrl K</kbd>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur">
          <nav className="flex items-center gap-1 md:hidden" aria-label="Main (compact)">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                aria-label={label}
                className={({ isActive }) => cn("rounded-md p-1.5 text-muted-foreground", isActive && "bg-accent text-accent-foreground")}
              >
                <Icon className="size-4" />
              </NavLink>
            ))}
          </nav>

          <ol className="flex min-w-0 items-center gap-1 text-sm" aria-label="Breadcrumb">
            {trail.map((c, i) => (
              <li key={i} className="flex min-w-0 items-center gap-1">
                {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
                {c.to && i < trail.length - 1 ? (
                  <Link to={c.to} className={cn("truncate text-muted-foreground hover:text-foreground", c.mono && "max-w-[22ch] font-mono text-xs")}>
                    {c.label}
                  </Link>
                ) : (
                  <span className="truncate font-medium">{c.label}</span>
                )}
              </li>
            ))}
          </ol>

          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={() => setPaletteOpen(true)}
              aria-label="Open quick switcher"
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-accent-foreground md:hidden"
            >
              <Command className="size-4" />
            </button>
            <button
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              className="rounded-md p-1.5 text-muted-foreground transition hover:bg-accent hover:text-accent-foreground"
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </header>

        {STATIC && (
          <div className="shrink-0 border-b bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            Demo: read-only results of recorded runs on synthetic and public documents. Nothing you do here is uploaded.
          </div>
        )}
        <main className="scroll-thin min-h-0 flex-1 overflow-auto">{children}</main>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}

/** Standard padded, max-width page body. Full-bleed views (document, graph) skip it. */
export function Page({ children, className }) {
  return <div className={cn("mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6", className)}>{children}</div>
}
