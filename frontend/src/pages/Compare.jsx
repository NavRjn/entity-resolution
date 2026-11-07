import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ArrowLeftRight, GitCompareArrows } from "lucide-react"

import { Page } from "@/components/AppShell"
import DataGrid from "@/components/DataGrid"
import { EmptyState, ErrorNote, PageHeader, PageSkeleton, RelBadge, TypeBadge } from "@/components/kit"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useApi } from "@/lib/api"
import { compareRuns } from "@/lib/compare"
import { fmtCost, fmtSecs } from "@/lib/entities"
import { selectFilter } from "@/lib/gridFilters"
import { useRun } from "@/lib/useRun"
import { cn } from "@/lib/utils"

const STATUS = {
  added: { label: "Added", cls: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30" },
  removed: { label: "Removed", cls: "bg-red-50 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-400/30" },
  retyped: { label: "Retyped", cls: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30" },
  unchanged: { label: "Unchanged", cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-200 dark:border-slate-400/30" },
}
const ORDER = ["added", "removed", "retyped", "unchanged"]

function StatusBadge({ status }) {
  return <Badge variant="outline" className={cn("rounded-md font-medium", STATUS[status].cls)}>{STATUS[status].label}</Badge>
}

const delta = (a, b, fmt = (v) => v) => (a == null || b == null || a === b ? null : `${b > a ? "+" : "−"}${fmt(Math.abs(b - a))}`)

function RunPicker({ label, value, onChange, runs }) {
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      <select value={value || ""} onChange={(e) => onChange(e.target.value || null)} className="h-8 w-full rounded-lg border bg-card px-2 text-sm" aria-label={label}>
        <option value="">Choose a run…</option>
        {runs.map((r) => <option key={r.run_id} value={r.run_id}>{(r.source_name || r.run_id)} · {r.run_id}</option>)}
      </select>
    </label>
  )
}

function Side({ label, run }) {
  const s = run.summary || {}
  return (
    <div className="min-w-0 rounded-xl border bg-card p-3 shadow-xs">
      <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="truncate text-sm font-semibold">{s.source_name || "–"}</div>
      <div className="truncate font-mono text-[11px] text-muted-foreground">{s.git_sha || "–"} · {s.backend || "?"}{s.model ? ` · ${s.model}` : ""}</div>
    </div>
  )
}

export default function Compare() {
  const [params, setParams] = useSearchParams()
  const a = params.get("a")
  const b = params.get("b")
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n }, { replace: true })

  const list = useApi("/api/runs")
  const runs = useMemo(() => (list.data || []).filter((r) => r.status === "completed"), [list.data])
  const runA = useRun(a)
  const runB = useRun(b)
  const [tab, setTab] = useState("entities")
  const [show, setShow] = useState(() => new Set(["added", "removed", "retyped"]))

  const ready = a && b && !runA.loading && !runB.loading && !runA.error && !runB.error && runA.status === "completed" && runB.status === "completed"
  const diff = useMemo(() => (ready ? compareRuns(runA, runB) : null), [ready, runA, runB])

  const entityCols = useMemo(() => [
    { accessorKey: "status", header: "Change", size: 105, filterFn: selectFilter, meta: { filter: "select", options: ORDER.map((s) => STATUS[s].label), text: (r) => STATUS[r.status].label }, accessorFn: (r) => STATUS[r.status].label, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    { accessorKey: "name", header: "Entity", size: 320, meta: { filter: "text" }, cell: ({ row }) => <span className="font-medium">{row.original.name}{row.original.nameB && row.original.nameB !== row.original.name ? <span className="font-normal text-muted-foreground"> → {row.original.nameB}</span> : null}</span> },
    { accessorKey: "typeA", header: "Type in A", size: 120, meta: { text: (r) => r.typeA || "" }, cell: ({ row }) => (row.original.typeA ? <TypeBadge type={row.original.typeA} /> : <span className="text-muted-foreground">–</span>) },
    { accessorKey: "typeB", header: "Type in B", size: 120, meta: { text: (r) => r.typeB || "" }, cell: ({ row }) => (row.original.typeB ? <TypeBadge type={row.original.typeB} /> : <span className="text-muted-foreground">–</span>) },
    { accessorKey: "citesA", header: "Cites A", size: 80, meta: { align: "right" }, cell: ({ getValue }) => getValue() ?? "–" },
    { accessorKey: "citesB", header: "Cites B", size: 80, meta: { align: "right" }, cell: ({ getValue }) => getValue() ?? "–" },
  ], [])

  const relCols = useMemo(() => [
    { accessorKey: "status", header: "Change", size: 105, filterFn: selectFilter, meta: { filter: "select", options: ORDER.map((s) => STATUS[s].label), text: (r) => STATUS[r.status].label }, accessorFn: (r) => STATUS[r.status].label, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    { accessorKey: "source", header: "Source", size: 230, meta: { filter: "text" }, cell: ({ getValue }) => <span className="font-medium">{getValue()}</span> },
    { accessorKey: "relA", header: "Type in A", size: 130, meta: { text: (r) => r.relA || "" }, cell: ({ row }) => (row.original.relA ? <RelBadge type={row.original.relA} /> : <span className="text-muted-foreground">–</span>) },
    { accessorKey: "relB", header: "Type in B", size: 130, meta: { text: (r) => r.relB || "" }, cell: ({ row }) => (row.original.relB ? <RelBadge type={row.original.relB} /> : <span className="text-muted-foreground">–</span>) },
    { accessorKey: "target", header: "Target", size: 230, meta: { filter: "text" }, cell: ({ getValue }) => <span className="font-medium">{getValue()}</span> },
    { accessorKey: "evidence", header: "Evidence", size: 420, meta: { filter: "text" }, cell: ({ getValue }) => <span className="font-serif text-muted-foreground">{getValue() ? `“${getValue()}”` : ""}</span> },
  ], [])

  const rows = diff ? diff[tab].filter((r) => show.has(r.status)) : []
  const counts = diff?.counts[tab]
  const toggle = (s) => setShow((cur) => { const n = new Set(cur); if (n.has(s)) n.delete(s); else n.add(s); return n })

  return (
    <Page>
      <PageHeader eyebrow="Analysis" title="Compare runs" description="What changed between two extractions: a baseline run (A) and a run judged against it (B). Entities match on normalised name or alias." />

      <div className="flex flex-wrap items-end gap-3">
        <RunPicker label="A · baseline" value={a} onChange={(v) => set("a", v)} runs={runs} />
        <Button variant="outline" size="icon" aria-label="Swap A and B" disabled={!a && !b} onClick={() => setParams(() => { const n = new URLSearchParams(); if (b) n.set("a", b); if (a) n.set("b", a); return n }, { replace: true })}>
          <ArrowLeftRight />
        </Button>
        <RunPicker label="B · compared" value={b} onChange={(v) => set("b", v)} runs={runs} />
      </div>

      {list.loading && <PageSkeleton />}
      {list.error && <ErrorNote error={list.error} />}

      {!a || !b ? (
        !list.loading && <EmptyState icon={GitCompareArrows} title="Pick two runs">Choose a baseline and a run to compare, for example the same document before and after a pipeline change. You can also tick two runs on the <Link to="/runs" className="underline">Runs</Link> page.</EmptyState>
      ) : runA.loading || runB.loading ? (
        <PageSkeleton />
      ) : runA.error || runB.error ? (
        <ErrorNote error={runA.error || runB.error} />
      ) : !ready ? (
        <ErrorNote error={new Error("Both runs must be completed to compare them.")} />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <Side label="A · baseline" run={runA} />
            <Side label="B · compared" run={runB} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Entities", runA.entities.length, runB.entities.length],
              ["Relationships", runA.relationships.length, runB.relationships.length],
              ["Cost", runA.summary?.cost_usd, runB.summary?.cost_usd, fmtCost],
              ["Time", runA.summary?.latency_s, runB.summary?.latency_s, fmtSecs],
            ].map(([label, x, y, fmt]) => (
              <div key={label} className="rounded-xl border bg-card p-4 shadow-xs">
                <div className="text-xs font-medium text-muted-foreground">{label}</div>
                <div className="tnum mt-1 flex items-baseline gap-2">
                  <span className="text-lg text-muted-foreground">{fmt ? fmt(x) : x}</span>
                  <span className="text-muted-foreground">→</span>
                  <span className="text-2xl font-semibold">{fmt ? fmt(y) : y}</span>
                  {delta(x, y, fmt) && <span className="text-xs text-muted-foreground">{delta(x, y, fmt)}</span>}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist" aria-label="What to compare">
              {[["entities", "Entities"], ["relationships", "Relationships"]].map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("rounded-md px-3 py-1 text-xs font-medium", tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" aria-label="Show changes">
              {ORDER.map((s) => (
                <button key={s} onClick={() => toggle(s)} aria-pressed={show.has(s)} className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition", show.has(s) ? STATUS[s].cls : "text-muted-foreground opacity-60")}>
                  {STATUS[s].label} <span className="tnum">{counts[s]}</span>
                </button>
              ))}
            </div>
          </div>

          <DataGrid
            key={tab}
            data={rows}
            columns={tab === "entities" ? entityCols : relCols}
            getRowId={(r) => r.id}
            filename={`compare_${tab}_${a}_vs_${b}`}
            emptyText={!show.size ? "Select at least one category" : ORDER.every((s) => !show.has(s) || !counts[s]) && counts.unchanged ? `No differences. ${counts.unchanged} unchanged: switch on "Unchanged" to list them.` : "Nothing in these categories"}
          />
        </>
      )}
    </Page>
  )
}
