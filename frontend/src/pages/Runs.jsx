import { Fragment, useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowDown, ArrowUp, ChevronRight, GitCompareArrows, ListChecks, Plus, Search } from "lucide-react"

import { Page } from "@/components/AppShell"
import { EmptyState, ErrorNote, PageHeader, PageSkeleton, StatusPill, TypeBar } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { STATIC, useApi } from "@/lib/api"
import { batchOf, fmtCost, fmtDate, fmtSecs, runDate } from "@/lib/entities"
import { cn } from "@/lib/utils"

const COLS = [
  { key: "pick", label: "", nosort: true },
  { key: "status", label: "Status" },
  { key: "name", label: "Run" },
  { key: "dataset", label: "Dataset · backend" },
  { key: "n_entities", label: "Entities", num: true },
  { key: "n_relationships", label: "Rel.", num: true },
  { key: "mix", label: "Type mix", nosort: true },
  { key: "cost_usd", label: "Cost", num: true },
  { key: "latency_s", label: "Time", num: true },
  { key: "date", label: "Created" },
]

const sortValue = (r, key) =>
  key === "name" ? (r.source_name || r.run_id).toLowerCase()
  : key === "date" ? runDate(r)?.getTime() ?? 0
  : key === "dataset" ? `${r.dataset || ""}${r.backend || ""}`
  : r[key]

export default function Runs() {
  const { data, error, loading } = useApi("/api/runs")
  const navigate = useNavigate()
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [dataset, setDataset] = useState("all")
  const [grouped, setGrouped] = useState(true)
  const [sort, setSort] = useState({ key: "date", dir: "desc" })
  const [open, setOpen] = useState({})
  const [picked, setPicked] = useState([])
  const pick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]))

  const runs = useMemo(() => data || [], [data])
  const datasets = useMemo(() => [...new Set(runs.map((r) => r.dataset).filter(Boolean))].sort(), [runs])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = runs.filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (dataset === "all" || r.dataset === dataset) &&
        (!q || `${r.run_id} ${r.source_name || ""} ${r.dataset || ""}`.toLowerCase().includes(q))
    )
    const dir = sort.dir === "asc" ? 1 : -1
    return list.sort((a, b) => {
      const x = sortValue(a, sort.key)
      const y = sortValue(b, sort.key)
      if (x == null && y == null) return 0
      if (x == null) return 1
      if (y == null) return -1
      return (x < y ? -1 : x > y ? 1 : 0) * dir
    })
  }, [runs, search, status, dataset, sort])

  /** [{batch|null, runs}] in order of first appearance; single runs stay ungrouped. */
  const groups = useMemo(() => {
    if (!grouped) return rows.map((r) => ({ batch: null, runs: [r] }))
    const out = []
    const seen = new Map()
    for (const r of rows) {
      const b = batchOf(r.run_id)
      if (!b) out.push({ batch: null, runs: [r] })
      else if (seen.has(b)) seen.get(b).runs.push(r)
      else {
        const g = { batch: b, runs: [r] }
        seen.set(b, g)
        out.push(g)
      }
    }
    return out
  }, [rows, grouped])

  if (loading) return <Page><PageSkeleton /></Page>
  if (error) return <Page><ErrorNote error={error} /></Page>

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" || key === "dataset" ? "asc" : "desc" }))

  const sum = (g, k) => g.runs.reduce((a, r) => a + (r[k] || 0), 0)

  const runRow = (r, indent = false) => (
    <tr
      key={r.run_id}
      onClick={() => r.status === "completed" && navigate(`/runs/${r.run_id}`)}
      className={cn("border-b transition-colors last:border-0", r.status === "completed" && "cursor-pointer hover:bg-accent/50")}
    >
      <td className="w-8 px-3 py-2" onClick={(e) => e.stopPropagation()}>
        {r.status === "completed" && (
          <input type="checkbox" checked={picked.includes(r.run_id)} onChange={() => pick(r.run_id)} aria-label={`Select ${r.run_id} for comparison`} className="accent-[var(--primary)]" />
        )}
      </td>
      <td className="px-3 py-2"><StatusPill status={r.status} /></td>
      <td className={cn("max-w-[22rem] px-3 py-2", indent && "pl-9")}>
        <div className="truncate font-medium">{r.source_name || r.run_id}</div>
        <div className="truncate font-mono text-[11px] text-muted-foreground">{r.run_id}</div>
      </td>
      <td className="px-3 py-2 text-xs text-muted-foreground">
        {r.dataset || r.backend ? <>{r.dataset}<span className="mx-1">·</span>{r.backend || "docling"}</> : "–"}
      </td>
      <td className="tnum px-3 py-2 text-right">{r.n_entities ?? "–"}</td>
      <td className="tnum px-3 py-2 text-right">{r.n_relationships ?? "–"}</td>
      <td className="w-28 px-3 py-2"><TypeBar counts={r.types} /></td>
      <td className="tnum px-3 py-2 text-right text-muted-foreground">{fmtCost(r.cost_usd)}</td>
      <td className="tnum px-3 py-2 text-right text-muted-foreground">{fmtSecs(r.latency_s)}</td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{fmtDate(runDate(r))}</td>
    </tr>
  )

  return (
    <Page>
      <PageHeader
        eyebrow="History"
        title="Runs"
        description={`${runs.length} runs. Click a completed run to inspect its entities, relationships, document and graph.`}
        actions={
          <>
            <Button asChild variant="outline" disabled={picked.length !== 2}>
              {picked.length === 2 ? <Link to={`/runs/compare?a=${picked[0]}&b=${picked[1]}`}><GitCompareArrows /> Compare 2 selected</Link> : <span aria-disabled className="pointer-events-none opacity-50"><GitCompareArrows /> Tick two runs to compare</span>}
            </Button>
            {!STATIC && <Button asChild><Link to="/uploads/new"><Plus /> New analysis</Link></Button>}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search file, run id or dataset…"
            className="h-8 w-full rounded-lg border bg-card pl-8 pr-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded-lg border bg-card px-2 text-sm" aria-label="Status filter">
          <option value="all">All statuses</option>
          <option value="completed">Completed</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
        {datasets.length > 0 && (
          <select value={dataset} onChange={(e) => setDataset(e.target.value)} className="h-8 rounded-lg border bg-card px-2 text-sm" aria-label="Dataset filter">
            <option value="all">All datasets</option>
            {datasets.map((d) => <option key={d}>{d}</option>)}
          </select>
        )}
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} className="accent-[var(--primary)]" />
          Group evaluation batches
        </label>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={ListChecks} title="No runs match">Adjust the filters, or start a new analysis.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-xs text-muted-foreground">
                {COLS.map((c) => (
                  <th key={c.key} className={cn("px-3 py-2 font-medium", c.num ? "text-right" : "text-left")} aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {c.nosort ? c.label : (
                      <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-foreground">
                        {c.label}
                        {sort.key === c.key && (sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) =>
                g.batch ? (
                  <Fragment key={g.batch}>
                    <tr className="cursor-pointer border-b bg-muted/30 hover:bg-muted/60" onClick={() => setOpen((o) => ({ ...o, [g.batch]: !o[g.batch] }))}>
                      <td colSpan={3} className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <ChevronRight className={cn("size-4 text-muted-foreground transition-transform", open[g.batch] && "rotate-90")} />
                          <span className="font-mono text-xs">{g.batch}</span>
                          <span className="rounded-md bg-background px-1.5 text-[11px] text-muted-foreground ring-1 ring-border">{g.runs.length} runs</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">{g.runs[0].dataset || ""}</td>
                      <td className="tnum px-3 py-2 text-right">{sum(g, "n_entities")}</td>
                      <td className="tnum px-3 py-2 text-right">{sum(g, "n_relationships")}</td>
                      <td className="w-28 px-3 py-2">
                        <TypeBar counts={g.runs.reduce((acc, r) => { for (const [t, n] of Object.entries(r.types || {})) acc[t] = (acc[t] || 0) + n; return acc }, {})} />
                      </td>
                      <td className="tnum px-3 py-2 text-right text-muted-foreground">{fmtCost(sum(g, "cost_usd"))}</td>
                      <td className="tnum px-3 py-2 text-right text-muted-foreground">{fmtSecs(sum(g, "latency_s"))}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{fmtDate(runDate(g.runs[0]))}</td>
                    </tr>
                    {open[g.batch] && g.runs.map((r) => runRow(r, true))}
                  </Fragment>
                ) : (
                  runRow(g.runs[0])
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  )
}
