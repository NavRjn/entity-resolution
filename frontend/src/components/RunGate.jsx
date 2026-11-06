import { Link } from "react-router-dom"
import { AlertTriangle, Hourglass } from "lucide-react"

import { Page } from "@/components/AppShell"
import { EmptyState, ErrorNote, PageSkeleton } from "@/components/kit"
import { Button } from "@/components/ui/button"

/** Wraps a run view: shows loading / error / pending / failed states, otherwise renders children. */
export default function RunGate({ runId, run, fullBleed = false, children }) {
  const shell = (node) => (fullBleed ? <div className="p-6">{node}</div> : <Page>{node}</Page>)
  if (run.loading) return shell(<PageSkeleton />)
  if (run.error) return shell(<ErrorNote error={run.error} />)
  if (run.status === "failed") {
    return shell(
      <EmptyState icon={AlertTriangle} title="This run failed" action={<Button asChild variant="outline"><Link to="/runs">Back to runs</Link></Button>}>
        <span className="font-mono text-xs">{runId}</span>
        <br />
        {run.runError || "No error detail was recorded."}
      </EmptyState>
    )
  }
  if (run.status === "pending") {
    return shell(
      <EmptyState icon={Hourglass} title="Still processing" action={<Button variant="outline" onClick={() => window.location.reload()}>Refresh</Button>}>
        Run <span className="font-mono text-xs">{runId}</span> has not produced results yet.
      </EmptyState>
    )
  }
  return children
}
