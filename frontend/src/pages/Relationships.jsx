import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ExternalLink, Grid3x3, Table2, X } from "lucide-react"

import { Page } from "@/components/AppShell"
import DataGrid from "@/components/DataGrid"
import RunGate from "@/components/RunGate"
import RunHeader from "@/components/RunHeader"
import { EmptyState, RelBadge, StatTile, TypeBadge } from "@/components/kit"
import { REL_ORDER, relStyle, spanLink, typeStyle } from "@/lib/entities"
import { numFilter, selectFilter } from "@/lib/gridFilters"
import { useRun } from "@/lib/useRun"
import { cn } from "@/lib/utils"

const MATRIX_LIMIT = 45

export default function Relationships() {
  const { runId } = useParams()
  const run = useRun(runId)
  const [view, setView] = useState("sheet")
  const [selectedId, setSelectedId] = useState(null)

  const rows = useMemo(
    () =>
      run.relationships.map((r, i) => {
        const src = run.byId.get(r.source_entity_id)
        const tgt = run.byId.get(r.target_entity_id)
        const cite = r.citation && r.citation.end_char > r.citation.start_char ? r.citation : null
        return {
          id: String(i),
          srcId: r.source_entity_id,
          tgtId: r.target_entity_id,
          source: src?.canonical_name || r.source_entity_id,
          srcType: src?.entity_type,
          rel: relStyle(r.relationship_type).label,
          relType: r.relationship_type,
          target: tgt?.canonical_name || r.target_entity_id,
          tgtType: tgt?.entity_type,
          evidence: (r.citation?.quote || "").replace(/\s+/g, " ").trim(),
          cite,
          offset: cite?.start_char ?? null,
        }
      }),
    [run.relationships, run.byId]
  )

  const byRel = useMemo(() => {
    const m = {}
    for (const r of rows) m[r.relType] = (m[r.relType] || 0) + 1
    return m
  }, [rows])

  const columns = useMemo(
    () => [
      { accessorKey: "source", header: "Source", size: 240, meta: { filter: "text" }, cell: ({ row }) => <Ent name={row.original.source} type={row.original.srcType} /> },
      { accessorKey: "rel", header: "Relationship", size: 150, filterFn: selectFilter, meta: { filter: "select", options: REL_ORDER.map((k) => relStyle(k).label) }, cell: ({ row }) => <RelBadge type={row.original.relType} /> },
      { accessorKey: "target", header: "Target", size: 240, meta: { filter: "text" }, cell: ({ row }) => <Ent name={row.original.target} type={row.original.tgtType} /> },
      { accessorKey: "evidence", header: "Evidence", size: 460, meta: { filter: "text" }, cell: ({ getValue }) => <span className="font-serif text-muted-foreground">{getValue() ? `“${getValue()}”` : "No evidence"}</span> },
      { accessorKey: "offset", header: "Offset", size: 90, filterFn: numFilter, meta: { filter: "num", align: "right" }, cell: ({ getValue }) => <span className="font-mono text-xs">{getValue() ?? "–"}</span> },
    ],
    []
  )

  const selected = selectedId != null ? rows.find((r) => r.id === selectedId) : null
  const connected = useMemo(() => new Set(rows.flatMap((r) => [r.srcId, r.tgtId])).size, [rows])

  return (
    <RunGate runId={runId} run={run}>
      <Page>
        <RunHeader runId={runId} summary={run.summary} counts={{ entities: run.entities.length, relationships: run.relationships.length }} />

        <div className="grid gap-3 lg:grid-cols-[1fr_1fr_2fr]">
          <StatTile label="Relationships" value={rows.length} />
          <StatTile label="Connected entities" value={connected} hint={`of ${run.entities.length}`} />
          <div className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="mb-2 text-xs font-medium text-muted-foreground">By type</div>
            {rows.length === 0 ? (
              <div className="text-sm text-muted-foreground">None extracted</div>
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                {REL_ORDER.filter((k) => byRel[k]).concat(Object.keys(byRel).filter((k) => !REL_ORDER.includes(k))).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: relStyle(k).hex }} />
                    {relStyle(k).label} <span className="tnum font-medium">{byRel[k]}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={Table2} title="No relationships were extracted for this run">
            Older runs and runs made with the relationship pass disabled have entities only.
          </EmptyState>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight">Relationships</h2>
              <div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist" aria-label="View">
                {[["sheet", "Sheet", Table2], ["matrix", "Matrix", Grid3x3]].map(([k, label, Icon]) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={view === k}
                    onClick={() => setView(k)}
                    className={cn("inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium", view === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
                  >
                    <Icon className="size-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className={cn("grid items-start gap-4", selected && "xl:grid-cols-[minmax(0,1fr)_360px]")}>
              {view === "sheet" ? (
                <DataGrid data={rows} columns={columns} getRowId={(r) => r.id} activeId={selectedId} filename={`relationships_${runId}`} onRowClick={(r) => setSelectedId(r.id)} />
              ) : (
                <Matrix rows={rows} entities={run.entities} degree={run.degree} selectedId={selectedId} onSelect={setSelectedId} />
              )}

              {selected && (
                <aside className="rounded-xl border bg-card p-4 shadow-xs xl:sticky xl:top-4" aria-label="Relationship details">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <RelBadge type={selected.relType} />
                    <button onClick={() => setSelectedId(null)} aria-label="Close details" className="rounded-md p-1 text-muted-foreground hover:bg-accent"><X className="size-4" /></button>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2"><TypeBadge type={selected.srcType} /> <span className="font-medium">{selected.source}</span></div>
                    <div className="pl-1 text-xs text-muted-foreground">↓ {relStyle(selected.relType).label}</div>
                    <div className="flex flex-wrap items-center gap-2"><TypeBadge type={selected.tgtType} /> <span className="font-medium">{selected.target}</span></div>
                  </div>
                  <h3 className="mb-1 mt-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Evidence</h3>
                  <blockquote className="max-h-64 overflow-y-auto rounded-md border-l-2 bg-muted/40 p-2.5 font-serif text-sm leading-6" style={{ borderColor: relStyle(selected.relType).hex }}>
                    {selected.evidence || "No evidence recorded."}
                  </blockquote>
                  {selected.cite && (
                    <Link to={spanLink(runId, selected.cite)} className="mt-3 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      View in document <ExternalLink className="size-3" />
                    </Link>
                  )}
                </aside>
              )}
            </div>
          </>
        )}
      </Page>
    </RunGate>
  )
}

function Ent({ name, type }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ background: typeStyle(type).node }} />
      <span className="truncate font-medium">{name}</span>
    </span>
  )
}

/** Adjacency matrix: sources down, targets across, a coloured cell per relationship type. Most-connected entities first. */
function Matrix({ rows, entities, degree, selectedId, onSelect }) {
  const { ids, cells, truncated } = useMemo(() => {
    const connectedIds = [...new Set(rows.flatMap((r) => [r.srcId, r.tgtId]))]
    connectedIds.sort((a, b) => (degree.get(b) || 0) - (degree.get(a) || 0))
    const ids = connectedIds.slice(0, MATRIX_LIMIT)
    const keep = new Set(ids)
    const cells = new Map()
    for (const r of rows) {
      if (!keep.has(r.srcId) || !keep.has(r.tgtId)) continue
      const k = `${r.srcId}|${r.tgtId}`
      cells.set(k, [...(cells.get(k) || []), r])
    }
    return { ids, cells, truncated: connectedIds.length > MATRIX_LIMIT }
  }, [rows, degree])
  const ent = useMemo(() => new Map(entities.map((e) => [e.entity_id, e])), [entities])
  const label = (id) => ent.get(id)?.canonical_name || id

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="scroll-thin overflow-auto p-3" style={{ maxHeight: "calc(100vh - 22rem)" }}>
        <table className="border-separate border-spacing-0 text-[11px]">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 bg-card" />
              {ids.map((id) => (
                <th key={id} className="sticky top-0 z-10 h-32 bg-card p-0 align-bottom">
                  <div className="mx-auto w-6 overflow-hidden text-ellipsis whitespace-nowrap pb-1 text-left font-normal text-muted-foreground" style={{ writingMode: "vertical-rl", height: 124 }} title={label(id)}>
                    {label(id)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ids.map((src) => (
              <tr key={src}>
                <th className="sticky left-0 z-10 max-w-48 truncate bg-card pr-2 text-right font-normal" title={label(src)}>
                  <span className="mr-1.5 inline-block size-1.5 rounded-full align-middle" style={{ background: typeStyle(ent.get(src)?.entity_type).node }} />
                  {label(src)}
                </th>
                {ids.map((tgt) => {
                  const hit = cells.get(`${src}|${tgt}`)
                  const first = hit?.[0]
                  return (
                    <td key={tgt} className="size-6 border border-border/60 p-0.5">
                      {first ? (
                        <button
                          onClick={() => onSelect(first.id)}
                          title={hit.map((h) => `${h.source} → ${h.rel} → ${h.target}`).join("\n")}
                          aria-label={`${first.source} ${first.rel} ${first.target}`}
                          className={cn("flex size-full items-center justify-center rounded-sm text-[9px] font-semibold text-white", hit.some((h) => h.id === selectedId) && "ring-2 ring-foreground")}
                          style={{ background: relStyle(first.relType).hex }}
                        >
                          {hit.length > 1 ? hit.length : ""}
                        </button>
                      ) : src === tgt ? (
                        <div className="size-full rounded-sm bg-muted" />
                      ) : null}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
        {REL_ORDER.map((k) => (
          <span key={k} className="inline-flex items-center gap-1"><span className="size-2 rounded-sm" style={{ background: relStyle(k).hex }} />{relStyle(k).label}</span>
        ))}
        {truncated && <span className="ml-auto">Showing the {MATRIX_LIMIT} most-connected entities</span>}
      </div>
    </div>
  )
}
