import { Link, useLocation } from "react-router-dom"
import { FileText, GitFork, PlayCircle, Table2, Users } from "lucide-react"

import { cn } from "@/lib/utils"

const TABS = [
  { key: "entities", label: "Entities", icon: Users, to: (id) => `/runs/${id}` },
  { key: "relationships", label: "Relationships", icon: Table2, to: (id) => `/runs/${id}/relationships` },
  { key: "document", label: "Document", icon: FileText, to: (id) => `/runs/${id}/document` },
  { key: "graph", label: "Graph", icon: GitFork, to: (id) => `/runs/${id}/graph` },
  { key: "replay", label: "Replay", icon: PlayCircle, to: (id) => `/runs/${id}/replay` },
]

function activeKey(pathname) {
  if (pathname.endsWith("/relationships")) return "relationships"
  if (pathname.endsWith("/document")) return "document"
  if (pathname.endsWith("/graph")) return "graph"
  if (pathname.endsWith("/replay")) return "replay"
  return "entities"
}

/** The one tab bar shared by the run views, so every view links to every other. */
export default function RunNav({ runId, counts = {}, className = "" }) {
  const active = activeKey(useLocation().pathname)

  return (
    <nav className={cn("flex gap-1 overflow-x-auto border-b", className)} aria-label="Run views">
      {TABS.map(({ key, label, icon: Icon, to }) => (
        <Link
          key={key}
          to={to(runId)}
          aria-current={active === key ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            active === key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          <Icon className="size-4" />
          {label}
          {counts[key] != null && <span className="tnum rounded-full bg-muted px-1.5 text-[11px] font-normal text-muted-foreground">{counts[key]}</span>}
        </Link>
      ))}
    </nav>
  )
}
