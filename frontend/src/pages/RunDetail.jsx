import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { LayoutGrid, Table2 } from "lucide-react"

import { Page } from "@/components/AppShell"
import DataGrid from "@/components/DataGrid"
import EntityInspector from "@/components/EntityInspector"
import RunGate from "@/components/RunGate"
import RunHeader from "@/components/RunHeader"
import { StatTile, TypeBadge, TypeBar, TypeLegend } from "@/components/kit"
import { TYPE_ORDER, anchoredCitations, citationLabel, countTypes, typeKey, typeStyle } from "@/lib/entities"
import { numFilter, selectFilter } from "@/lib/gridFilters"
import { useRun } from "@/lib/useRun"
import { cn } from "@/lib/utils"

const typeLabels = TYPE_ORDER.map((t) => typeStyle(t).label)

function matchOf(cites) {
  if (!cites.length) return "not located"
  return citationLabel(cites.find((c) => c.match === "verbatim") || cites[0])
}

export default function RunDetail() {
  const { runId } = useParams()
  const run = useRun(runId)
  const [view, setView] = useState("sheet")
  const [selectedId, setSelectedId] = useState(null)

  const rows = useMemo(
    () =>
      run.entities.map((e) => {
        const cites = anchoredCitations(e)
        return {
          id: e.entity_id,
          entity: e,
          name: e.canonical_name,
          type: typeKey(e.entity_type),
          typeLabel: typeStyle(e.entity_type).label,
          aliases: e.aliases || [],
          nCites: cites.length,
          match: matchOf(cites),
          degree: run.degree.get(e.entity_id) || 0,
          offset: cites[0]?.start_char ?? null,
        }
      }),
    [run.entities, run.degree]
  )

  const columns = useMemo(
    () => [
      { accessorKey: "name", header: "Entity", size: 300, meta: { filter: "text" }, cell: ({ getValue }) => <span className="font-medium">{getValue()}</span> },
      { accessorKey: "typeLabel", header: "Type", size: 120, filterFn: selectFilter, meta: { filter: "select", options: typeLabels }, cell: ({ row }) => <TypeBadge type={row.original.type} /> },
      { accessorKey: "aliases", header: "Aliases", size: 260, filterFn: "includesString", meta: { filter: "text", text: (r) => r.aliases.join("; ") }, cell: ({ getValue }) => <span className="text-muted-foreground">{getValue().join(", ")}</span> },
      { accessorKey: "nCites", header: "Citations", size: 95, filterFn: numFilter, meta: { filter: "num", align: "right" } },
      { accessorKey: "match", header: "Match", size: 120, filterFn: selectFilter, meta: { filter: "select", options: ["exact quote", "name match", "co-mentioned", "not located"] }, cell: ({ getValue }) => <span className="text-muted-foreground">{getValue()}</span> },
      { accessorKey: "degree", header: "Relations", size: 95, filterFn: numFilter, meta: { filter: "num", align: "right" } },
      { accessorKey: "offset", header: "First offset", size: 105, filterFn: numFilter, meta: { filter: "num", align: "right" }, cell: ({ getValue }) => <span className="font-mono text-xs">{getValue() ?? "–"}</span> },
    ],
    []
  )

  const types = useMemo(() => countTypes(run.entities), [run.entities])
  const located = rows.filter((r) => r.nCites > 0).length
  const selected = selectedId ? run.byId.get(selectedId) : null

  return (
    <RunGate runId={runId} run={run}>
      <Page>
        <RunHeader runId={runId} summary={run.summary} counts={{ entities: run.entities.length, relationships: run.relationships.length }} />

        <div className="grid gap-3 lg:grid-cols-[1fr_2fr]">
          <StatTile label="Entities" value={run.entities.length} hint={`${located} located in the document · ${run.relationships.length} relationships`} />
          <div className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="mb-2 text-xs font-medium text-muted-foreground">Composition</div>
            <TypeBar counts={types} height={10} />
            <TypeLegend counts={types} className="mt-2.5" />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-tight">Entities</h2>
          <div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist" aria-label="View">
            {[["sheet", "Sheet", Table2], ["cards", "Cards", LayoutGrid]].map(([k, label, Icon]) => (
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
            <DataGrid
              data={rows}
              columns={columns}
              getRowId={(r) => r.id}
              activeId={selectedId}
              filename={`entities_${runId}`}
              onRowClick={(r) => setSelectedId(r.id)}
              emptyText="No entities in this run"
            />
          ) : (
            <div className="space-y-5">
              {TYPE_ORDER.filter((t) => types[t]).map((t) => (
                <section key={t}>
                  <h3 className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <span className="size-2 rounded-full" style={{ background: typeStyle(t).node }} />
                    {typeStyle(t).label} <span className="tnum text-muted-foreground">{types[t]}</span>
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {rows.filter((r) => r.type === t).map((r) => (
                      <button
                        key={r.id}
                        onClick={() => setSelectedId(r.id)}
                        className={cn("rounded-lg border bg-card p-3 text-left shadow-xs transition hover:border-primary/40", selectedId === r.id && "border-primary ring-1 ring-primary")}
                      >
                        <div className="line-clamp-2 text-sm font-medium">{r.name}</div>
                        <div className="mt-1 flex gap-3 text-[11px] text-muted-foreground">
                          <span>{r.nCites} cit.</span>
                          <span>{r.degree} rel.</span>
                          {r.aliases.length > 0 && <span>{r.aliases.length} alias{r.aliases.length > 1 ? "es" : ""}</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {selected && (
            <div className="xl:sticky xl:top-4">
              <EntityInspector
                runId={runId}
                entity={selected}
                byId={run.byId}
                relationships={run.relationships}
                onClose={() => setSelectedId(null)}
                onSelect={(id) => run.byId.has(id) && setSelectedId(id)}
              />
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Double-check a claim at its source: <Link to={`/runs/${runId}/document`} className="underline">open the document</Link>, or press Enter on a selected row to inspect it.
        </p>
      </Page>
    </RunGate>
  )
}
