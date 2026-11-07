import { Link } from "react-router-dom"
import { Download, GitCompareArrows } from "lucide-react"

import RunNav from "@/components/RunNav"
import { PageHeader, StatusPill } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { API } from "@/lib/api"
import { fmtCost, fmtDate, fmtSecs, runDate } from "@/lib/entities"

function Meta({ label, children }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="truncate text-xs font-medium">{children}</div>
    </div>
  )
}

/** Title, provenance metadata and the shared view tabs for every run page. */
export default function RunHeader({ runId, summary, counts }) {
  const s = summary || {}
  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Run"
        title={s.source_name || runId}
        description={s.source_name ? <span className="font-mono text-xs">{runId}</span> : undefined}
        actions={
          <>
            {s.status && <StatusPill status={s.status} />}
            <Button asChild variant="outline" size="sm">
              <Link to={`/runs/compare?a=${runId}`}><GitCompareArrows /> Compare</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`${API}/api/runs/${runId}/export.xlsx`}><Download /> Excel register</a>
            </Button>
          </>
        }
      />
      {summary && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg border bg-card px-4 py-2.5 shadow-xs sm:grid-cols-3 lg:grid-cols-6">
          <Meta label="Backend">{[s.backend, s.dataset].filter(Boolean).join(" · ") || "–"}</Meta>
          <Meta label="Model">{s.model || "–"}</Meta>
          <Meta label="Cost">{fmtCost(s.cost_usd)}</Meta>
          <Meta label="Time">{fmtSecs(s.latency_s)}</Meta>
          <Meta label="Git"><span className="font-mono">{s.git_sha || "–"}</span></Meta>
          <Meta label="Created">{fmtDate(runDate(s))}</Meta>
        </div>
      )}
      <RunNav runId={runId} counts={counts} />
    </div>
  )
}
