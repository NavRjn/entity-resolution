import { useEffect, useMemo, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { Dialog } from "radix-ui"
import { CornerDownLeft, FileText, GitFork, Home, ListChecks, Search, Table2, Upload, Users } from "lucide-react"

import { STATIC, getJSON } from "@/lib/api"
import { citationLink, anchoredCitations, typeStyle } from "@/lib/entities"

/** Ctrl/Cmd+K quick switcher: pages, runs, and (inside a run) its entities. Hand-rolled on the radix Dialog. */
export default function CommandPalette({ open, onOpenChange }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/20 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[14vh] z-50 w-[min(92vw,560px)] -translate-x-1/2 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <Dialog.Title className="sr-only">Quick switcher</Dialog.Title>
          {/* mounted only while open, so query and selection reset on every open */}
          <PaletteBody close={() => onOpenChange(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PaletteBody({ close }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const runId = /^\/runs\/([^/]+)/.exec(pathname)?.[1]
  const inRun = runId && runId !== "creating" ? runId : null

  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const [runs, setRuns] = useState([])
  const [entities, setEntities] = useState([])

  useEffect(() => {
    let live = true
    getJSON("/api/runs").then((d) => live && setRuns(d)).catch(() => {})
    if (inRun) getJSON(`/api/runs/${inRun}`).then((d) => live && setEntities(d.entities || [])).catch(() => {})
    return () => {
      live = false
    }
  }, [inRun])

  const items = useMemo(() => {
    const pages = [
      { id: "p-home", group: "Go to", label: "Overview", icon: Home, to: "/" },
      { id: "p-runs", group: "Go to", label: "Runs", icon: ListChecks, to: "/runs" },
      ...(STATIC
        ? []
        : [
            { id: "p-uploads", group: "Go to", label: "Uploads", icon: Upload, to: "/uploads" },
            { id: "p-new", group: "Go to", label: "New analysis", icon: Upload, to: "/uploads/new" },
          ]),
    ]
    if (inRun) {
      pages.push(
        { id: "r-ent", group: "This run", label: "Entities", icon: Users, to: `/runs/${inRun}` },
        { id: "r-rel", group: "This run", label: "Relationships", icon: Table2, to: `/runs/${inRun}/relationships` },
        { id: "r-doc", group: "This run", label: "Document", icon: FileText, to: `/runs/${inRun}/document` },
        { id: "r-graph", group: "This run", label: "Graph", icon: GitFork, to: `/runs/${inRun}/graph` },
        { id: "r-replay", group: "This run", label: "Replay", icon: GitFork, to: `/runs/${inRun}/replay` }
      )
    }
    const ents = inRun
      ? entities.map((e) => ({
          id: `e-${e.entity_id}`,
          group: "Entities in this run",
          label: e.canonical_name,
          hint: typeStyle(e.entity_type).label,
          icon: Users,
          to: citationLink(inRun, e, anchoredCitations(e)[0]?.index ?? 0),
        }))
      : []
    const rs = runs.slice(0, 200).map((r) => ({
      id: `run-${r.run_id}`,
      group: "Runs",
      label: r.source_name || r.run_id,
      hint: r.run_id,
      icon: ListChecks,
      to: `/runs/${r.run_id}`,
    }))
    const q = query.trim().toLowerCase()
    const all = [...pages, ...ents, ...rs]
    const hit = q ? all.filter((i) => `${i.label} ${i.hint || ""}`.toLowerCase().includes(q)) : all
    return hit.slice(0, 40)
  }, [query, runs, entities, inRun])

  const go = (item) => {
    close()
    navigate(item.to)
  }

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, items.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault()
      go(items[active])
    }
  }

  let lastGroup = null
  return (
    <div onKeyDown={onKeyDown}>
      <div className="flex items-center gap-2 border-b px-3">
        <Search className="size-4 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          placeholder="Jump to a run, page or entity…"
          className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <kbd className="rounded border px-1.5 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
      </div>
      <div className="scroll-thin max-h-[50vh] overflow-y-auto p-1.5">
        {items.length === 0 && <div className="px-3 py-8 text-center text-sm text-muted-foreground">No matches</div>}
        {items.map((item, i) => {
          const header = item.group !== lastGroup ? item.group : null
          lastGroup = item.group
          const Icon = item.icon
          return (
            <div key={item.id}>
              {header && <div className="px-2 pb-1 pt-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{header}</div>}
              <button
                onMouseMove={() => setActive(i)}
                onClick={() => go(item)}
                ref={(el) => i === active && el?.scrollIntoView({ block: "nearest" })}
                className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm ${i === active ? "bg-accent text-accent-foreground" : ""}`}
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{item.label}</span>
                {item.hint && <span className="ml-auto truncate pl-3 font-mono text-[11px] text-muted-foreground">{item.hint}</span>}
                {i === active && !item.hint && <CornerDownLeft className="ml-auto size-3.5 text-muted-foreground" />}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
