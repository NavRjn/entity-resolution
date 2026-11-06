import { useEffect, useRef, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { AlertTriangle, Check, Loader2 } from "lucide-react"

import { Page } from "@/components/AppShell"
import { Button } from "@/components/ui/button"
import { API } from "@/lib/api"
import { fmtSecs } from "@/lib/entities"
import { cn } from "@/lib/utils"

export default function RunCreating() {
  const navigate = useNavigate()
  const { uploadId } = useLocation().state || {}
  const [runId, setRunId] = useState(null)
  const [error, setError] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const started = useRef(false)

  useEffect(() => {
    if (!uploadId) {
      navigate("/uploads")
      return
    }
    if (started.current) return // StrictMode double-invoke must not start two paid runs
    started.current = true
    fetch(`${API}/api/uploads/${uploadId}/run`, { method: "POST" })
      .then(async (resp) => {
        if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).detail || `Could not start run (${resp.status})`)
        return resp.json()
      })
      .then((d) => setRunId(d.run_id))
      .catch((e) => setError(e.message))
  }, [uploadId, navigate])

  useEffect(() => {
    if (!runId || error) return
    const poll = setInterval(async () => {
      try {
        const data = await (await fetch(`${API}/api/runs/${runId}`)).json()
        if (data.status === "completed") {
          clearInterval(poll)
          navigate(`/runs/${runId}`)
        } else if (data.status === "failed") {
          clearInterval(poll)
          setError(data.error || "The run failed.")
        }
      } catch {
        /* transient network error: keep polling */
      }
    }, 2000)
    return () => clearInterval(poll)
  }, [runId, error, navigate])

  useEffect(() => {
    if (error) return
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [error])

  const steps = [
    { label: "Document uploaded", state: "done" },
    { label: "Starting extraction", state: runId ? "done" : error ? "failed" : "active" },
    { label: "Extracting entities and relationships", state: error ? (runId ? "failed" : "todo") : runId ? "active" : "todo" },
    { label: "Saving results", state: "todo" },
  ]

  return (
    <Page className="max-w-xl pt-16">
      <div className="rounded-xl border bg-card p-6 shadow-xs">
        <h1 className="text-lg font-semibold tracking-tight">{error ? "Run failed" : "Creating your run"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {error ? "Nothing was saved for this run." : "This usually takes a minute or two; you'll be taken to the results automatically."}
        </p>

        <ol className="mt-5 space-y-3">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-3 text-sm">
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full border",
                  s.state === "done" && "border-emerald-500 bg-emerald-500 text-white",
                  s.state === "active" && "border-primary text-primary",
                  s.state === "failed" && "border-destructive bg-destructive text-white"
                )}
              >
                {s.state === "done" ? <Check className="size-3.5" /> : s.state === "active" ? <Loader2 className="size-3.5 animate-spin" /> : s.state === "failed" ? <AlertTriangle className="size-3.5" /> : null}
              </span>
              <span className={cn(s.state === "todo" ? "text-muted-foreground" : "font-medium")}>{s.label}</span>
            </li>
          ))}
        </ol>

        {error ? (
          <div className="mt-5 space-y-3">
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">{error}</div>
            {runId && <div className="font-mono text-xs text-muted-foreground">{runId}</div>}
            <Button asChild variant="outline"><Link to="/uploads">Back to uploads</Link></Button>
          </div>
        ) : (
          <div className="mt-5 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
            <span className="font-mono">{runId || "…"}</span>
            <span className="tnum">Elapsed {fmtSecs(elapsed)}</span>
          </div>
        )}
      </div>
    </Page>
  )
}
