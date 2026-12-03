import { useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, FileSearch, PlayCircle, Plus } from "lucide-react"

import { Page } from "@/components/AppShell"
import TrendChart from "@/components/TrendChart"
import { EmptyState, ErrorNote, PageHeader, PageSkeleton, StatTile, StatusPill, TypeBar } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { STATIC, useApi } from "@/lib/api"
import { fmtCost, fmtDate, fmtPct, runDate } from "@/lib/entities"

const SERIES = [
  { key: "entity_f1_lenient", label: "Entity F1 (lenient)", color: "#0284c7" },
  { key: "relation_f1_strict", label: "Relation F1 (strict)", color: "#ea580c" },
]

export default function Home() {
  const overview = useApi("/api/overview")
  const runsReq = useApi("/api/runs")
  const [chosen, setChosen] = useState(null)

  const history = overview.data?.history
  const runs = runsReq.data

  const datasets = useMemo(() => {
    const counts = {}
    for (const h of history || []) counts[h.dataset] = (counts[h.dataset] || 0) + 1
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name]) => name)
  }, [history])
  const dataset = chosen && datasets.includes(chosen) ? chosen : datasets[0]
  const rows = useMemo(() => (history || []).filter((h) => h.dataset === dataset), [history, dataset])

  const latestByDataset = useMemo(() => {
    const m = new Map()
    for (const h of history || []) m.set(h.dataset, h)
    return [...m.values()].reverse()
  }, [history])

  const completed = useMemo(() => (runs || []).filter((r) => r.status === "completed"), [runs])
  const documents = useMemo(() => new Set((runs || []).map((r) => r.source_name).filter(Boolean)).size, [runs])
  const oldestFirst = useMemo(() => [...completed].reverse().slice(-24), [completed])

  if (overview.loading || runsReq.loading) return <Page><PageSkeleton /></Page>
  if (overview.error || runsReq.error) {
    return (
      <Page>
        <ErrorNote error={overview.error || runsReq.error} />
        {!STATIC && <p className="text-sm text-muted-foreground">Is the API running? <code>uv run python -m uvicorn api.main:app --reload</code></p>}
      </Page>
    )
  }

  const t = overview.data.totals

  if (t.runs === 0) {
    return (
      <Page>
        <PageHeader eyebrow="Overview" title="Welcome" description="Extract entities and relationships from legal and insurance documents, with a citation for every claim." />
        <EmptyState
          icon={FileSearch}
          title="No analyses yet"
          action={<Button asChild><Link to="/uploads/new"><Plus /> Upload a document</Link></Button>}
        >
          Upload a .txt, .pdf or .docx file to create your first run. Results appear here as soon as one completes.
        </EmptyState>
      </Page>
    )
  }

  return (
    <Page>
      {STATIC ? (
        <DemoIntro runs={runs} />
      ) : (
        <PageHeader
          eyebrow="Overview"
          title="Workspace"
          description="Everything the pipeline has produced, and how extraction quality is trending."
          actions={<Button asChild><Link to="/uploads/new"><Plus /> New analysis</Link></Button>}
        />
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Runs" value={t.runs} hint={`${t.completed} completed${t.failed ? `, ${t.failed} failed` : ""}`} />
        <StatTile label="Documents" value={documents} hint="distinct sources" />
        <StatTile label="Entities" value={t.entities.toLocaleString()} spark={oldestFirst.map((r) => r.n_entities)} hint="across all runs" />
        <StatTile label="Relationships" value={t.relationships.toLocaleString()} spark={oldestFirst.map((r) => r.n_relationships)} hint="across all runs" />
        <StatTile label="LLM spend" value={fmtCost(t.cost_usd)} spark={oldestFirst.map((r) => r.cost_usd)} hint="recorded in ops.json" />
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">Extraction quality over time</h2>
            <p className="text-xs text-muted-foreground">One point per evalkit evaluation, oldest to latest.</p>
          </div>
          {datasets.length > 1 && (
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Dataset">
              {datasets.map((d) => (
                <button
                  key={d}
                  role="tab"
                  aria-selected={d === dataset}
                  onClick={() => setChosen(d)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${d === dataset ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {d}
                </button>
              ))}
            </div>
          )}
        </div>
        {rows.length ? (
          <>
            <TrendChart rows={rows} series={SERIES} />
            <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
              {SERIES.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
            </div>
          </>
        ) : (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No evaluations recorded yet. Run <code>uv run python -m evalkit -h</code> to start tracking quality.
          </p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="min-w-0 lg:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-tight">Recent runs</h2>
            <Link to="/runs" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              All runs <ArrowRight className="size-3" />
            </Link>
          </div>
          <div className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
            {(runs || []).slice(0, 6).map((r) => (
              <Link key={r.run_id} to={`/runs/${r.run_id}`} className="block px-4 py-3 transition hover:bg-accent/50">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{r.source_name || r.run_id}</div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">{r.run_id}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    <span className="tnum hidden sm:inline">{r.n_entities ?? "–"} entities · {r.n_relationships ?? "–"} rel.</span>
                    <StatusPill status={r.status} />
                  </div>
                </div>
                <TypeBar counts={r.types} className="mt-2" height={4} />
                <div className="mt-1 text-[11px] text-muted-foreground">{fmtDate(runDate(r))}</div>
              </Link>
            ))}
          </div>
        </section>

        <section className="min-w-0 lg:col-span-2">
          <h2 className="mb-2 text-base font-semibold tracking-tight">Latest evaluation per dataset</h2>
          <div className="space-y-2">
            {latestByDataset.length === 0 && <p className="text-sm text-muted-foreground">No evaluations yet.</p>}
            {latestByDataset.map((h) => (
              <div key={h.dataset} className="rounded-xl border bg-card p-3 shadow-xs">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">{h.dataset}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">{h.git_sha || "–"} · {h.n_docs ?? "?"} docs</span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                  {[["Entity F1", h.entity_f1_lenient], ["Precision", h.entity_precision], ["Recall", h.entity_recall], ["Rel. F1", h.relation_f1_strict]].map(([l, v]) => (
                    <div key={l}>
                      <div className="tnum text-sm font-semibold">{fmtPct(v)}</div>
                      <div className="text-[10px] text-muted-foreground">{l}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Page>
  )
}

/** Demo build only: what the tool does and where to start. */
function DemoIntro({ runs }) {
  const flagship = (runs || [])[0]
  return (
    <section className="rounded-xl border bg-card p-6 shadow-xs">
      <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Demo</div>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Who is who in your documents, with evidence for every claim</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        The pipeline reads legal and insurance documents, extracts people, companies, agreements and assets, merges their aliases into one
        entity each, and links them with typed relationships (controls, represents, participates in, transfers to, governs). Every entity
        carries a verbatim quote that is checked against the source, so an analyst can verify each finding in one click.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {flagship && (
          <Button asChild>
            <Link to={`/runs/${flagship.run_id}/replay`}><PlayCircle /> Watch a run: {flagship.source_name}</Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/runs">Browse all runs</Link>
        </Button>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Runs shown here are recorded results on synthetic or openly licensed documents. Quality figures below come from small evaluation
        samples and are indicative, not benchmarks.
      </p>
    </section>
  )
}
