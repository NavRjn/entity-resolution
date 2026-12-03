import { useEffect, useMemo, useRef, useState } from "react"
import ForceGraph2D from "react-force-graph-2d"
import { forceX, forceY } from "d3-force"
import { Link, useParams } from "react-router-dom"
import { Check, Loader2, Pause, Play, RotateCcw } from "lucide-react"

import RunGate from "@/components/RunGate"
import RunNav from "@/components/RunNav"
import { ErrorNote } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { useApi } from "@/lib/api"
import { buildSpans, fmtCost, fmtSecs, relStyle, typeStyle } from "@/lib/entities"
import { useRun } from "@/lib/useRun"
import { cn } from "@/lib/utils"

/* A replay of a recorded run: the stored outputs are revealed in pipeline order on a clock.
   Nothing is computed here; every highlight, entity and edge comes from the run's output.json. */

const SPEEDS = [1, 2, 4]

/** Entity mentions in document order. Validated citations first; entities whose citations do not line up
    with the text (older runs) fall back to every occurrence of their name and aliases. */
function mentionSpans(text, entities) {
  const spans = buildSpans(text, entities)
  const seen = new Set(spans.map((s) => s.entity.entity_id))
  const lower = text.toLowerCase()
  const free = (a, b) => !spans.some((s) => a < s.end && b > s.start)
  const names = []
  for (const e of entities) {
    if (seen.has(e.entity_id)) continue
    for (const n of new Set([e.canonical_name, ...(e.aliases || [])])) if (n && n.length > 2 && n.length < 120) names.push([n.toLowerCase(), e])
  }
  names.sort((a, b) => b[0].length - a[0].length) // longest first, so "Aurora Strategic Holdings, Inc." wins over "Aurora"
  for (const [n, e] of names) {
    for (let at = lower.indexOf(n); at >= 0; at = lower.indexOf(n, at + n.length)) {
      if (free(at, at + n.length)) spans.push({ start: at, end: at + n.length, entity: e })
    }
  }
  return spans.sort((a, b) => a.start - b.start)
}

/** Timeline of events with absolute times (ms at 1x). Stages mirror the pipeline. */
function buildTimeline(text, entities, relationships) {
  const spans = mentionSpans(text, entities)
  const events = []
  let t = 0
  const stage = (key, ms) => {
    events.push({ t, kind: "stage", key })
    t += ms
  }
  stage("read", 700)
  stage("chunk", 700)
  stage("extract", 0)
  const step = Math.min(260, 10000 / Math.max(1, spans.length))
  const firstSeen = new Set()
  for (const s of spans) {
    const first = !firstSeen.has(s.entity.entity_id)
    firstSeen.add(s.entity.entity_id)
    events.push({ t, kind: "mention", span: s, first })
    t += step
  }
  stage("validate", 1100)
  stage("merge", 0)
  const merged = entities.filter((e) => (e.aliases || []).length).slice(0, 12)
  for (const e of merged) {
    events.push({ t, kind: "merge", entity: e })
    t += 380
  }
  t += 300
  stage("relations", 0)
  const relStep = Math.max(120, Math.min(420, 8000 / Math.max(1, relationships.length)))
  for (const r of relationships) {
    events.push({ t, kind: "relation", rel: r })
    t += relStep
  }
  t += 400
  stage("done", 0)
  return { events, total: t, spans }
}

const STAGES = [
  { key: "read", label: "Read document" },
  { key: "chunk", label: "Split into overlapping chunks" },
  { key: "extract", label: "Extract entities (LLM)" },
  { key: "validate", label: "Check every quote against the source" },
  { key: "merge", label: "Merge aliases into canonical entities" },
  { key: "relations", label: "Extract relationships (LLM)" },
  { key: "done", label: "Done" },
]

function useElementSize() {
  const [el, setEl] = useState(null)
  const [size, setSize] = useState({ w: 400, h: 300 })
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, size]
}

/** Elapsed replay time in ms, advanced by requestAnimationFrame while playing. */
function useClock(total, speed) {
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(true)
  useEffect(() => {
    if (!playing) return
    let raf
    let last = performance.now()
    const tick = (now) => {
      const dt = (now - last) * speed
      last = now
      setElapsed((e) => {
        const next = Math.min(total, e + dt)
        if (next >= total) setPlaying(false)
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, total])
  const restart = () => {
    setElapsed(0)
    setPlaying(true)
  }
  return { elapsed, playing, setPlaying, restart }
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="tnum text-sm font-semibold">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
    </div>
  )
}

function ReplayBody({ runId, run, text }) {
  const { events, total, spans } = useMemo(() => buildTimeline(text, run.entities, run.relationships), [text, run.entities, run.relationships])
  const [speed, setSpeed] = useState(1)
  const { elapsed, playing, setPlaying, restart } = useClock(total, speed)

  // events are in time order: memoise on how many have fired, so derived data only changes when something happens
  const firstPending = events.findIndex((e) => e.t > elapsed)
  const doneCount = firstPending < 0 ? events.length : firstPending
  const done = useMemo(() => events.slice(0, doneCount), [events, doneCount])
  const stageNow = [...done].reverse().find((e) => e.kind === "stage")?.key || "read"
  const stageIdx = STAGES.findIndex((s) => s.key === stageNow)
  const finished = elapsed >= total

  const shownSpans = useMemo(() => done.filter((e) => e.kind === "mention").map((e) => e.span), [done])
  const nodeIds = useMemo(() => new Set(shownSpans.map((s) => s.entity.entity_id)), [shownSpans])
  const shownRels = useMemo(() => done.filter((e) => e.kind === "relation").map((e) => e.rel), [done])
  const lastSpan = shownSpans[shownSpans.length - 1]

  // keep the newest highlight in view
  const docRef = useRef(null)
  useEffect(() => {
    if (!lastSpan || !docRef.current) return
    const el = docRef.current.querySelector(`[data-at="${lastSpan.start}"]`)
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" })
  }, [lastSpan])

  // graph: nodes appear on first mention (all at the end, so entities without a located mention still show), edges in the relations stage
  // one stable object per entity: force-graph stores positions on it, so earlier nodes keep their place as the graph grows
  const nodeObjs = useMemo(() => new Map(run.entities.map((e) => [e.entity_id, { id: e.entity_id, name: e.canonical_name, type: e.entity_type }])), [run.entities])
  const graphData = useMemo(() => {
    const ids = finished ? new Set(run.entities.map((e) => e.entity_id)) : nodeIds
    const nodes = []
    for (const id of ids) if (nodeObjs.has(id)) nodes.push(nodeObjs.get(id))
    const links = shownRels
      .filter((r) => ids.has(r.source_entity_id) && ids.has(r.target_entity_id))
      .map((r, i) => ({ id: `${r.source_entity_id}-${r.target_entity_id}-${i}`, source: r.source_entity_id, target: r.target_entity_id, type: r.relationship_type }))
    return { nodes, links }
  }, [nodeIds, shownRels, nodeObjs, run.entities, finished])

  const [graphRef, size] = useElementSize()
  const fg = useRef(null)
  // a weak pull to the centre keeps unlinked nodes (all of them, until relations arrive) on screen
  useEffect(() => {
    const g = fg.current
    if (!g) return
    g.d3Force("charge")?.strength(-60)
    g.d3Force("x", forceX().strength(0.06))
    g.d3Force("y", forceY().strength(0.06))
  }, [])
  // keep the growing graph in frame while replaying; once finished, fit once and leave pan/zoom to the user
  useEffect(() => {
    if (finished) {
      const id = setTimeout(() => fg.current?.zoomToFit(500, 30), 600)
      return () => clearTimeout(id)
    }
    const id = setInterval(() => fg.current?.zoomToFit(400, 30), 900)
    return () => clearInterval(id)
  }, [finished])

  // log: newest first
  const log = done
    .filter((e) => (e.kind === "mention" && e.first) || e.kind === "merge" || e.kind === "relation")
    .slice(-40)
    .reverse()

  const s = run.summary || {}
  const verified = spans.filter((x) => x.cite != null).length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:px-6">
      {/* controls + stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2.5 shadow-xs">
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => (finished ? restart() : setPlaying(!playing))}>
            {finished ? <><RotateCcw /> Replay</> : playing ? <><Pause /> Pause</> : <><Play /> Play</>}
          </Button>
          {!finished && (
            <Button size="sm" variant="outline" onClick={restart} aria-label="Restart">
              <RotateCcw />
            </Button>
          )}
          <div className="flex rounded-md border" role="group" aria-label="Replay speed">
            {SPEEDS.map((v) => (
              <button
                key={v}
                onClick={() => setSpeed(v)}
                aria-pressed={speed === v}
                className={cn("px-2 py-1 text-xs font-medium", speed === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {v}×
              </button>
            ))}
          </div>
          <span className="hidden text-xs text-muted-foreground sm:inline">Replay of a recorded run: real outputs, shown in pipeline order.</span>
        </div>
        <div className="grid grid-cols-3 gap-x-5 gap-y-1 text-center sm:grid-cols-6">
          <Stat label="Entities" value={finished ? run.entities.length : nodeIds.size} />
          <Stat label="Relations" value={shownRels.length} />
          <Stat label="LLM calls" value={s.llm_calls ?? "–"} />
          <Stat label="Tokens" value={s.tokens ? s.tokens.toLocaleString() : "–"} />
          <Stat label="Cost" value={fmtCost(s.cost_usd)} />
          <Stat label="Real time" value={fmtSecs(s.latency_s)} />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* document */}
        <div className="flex min-h-[45vh] flex-col overflow-hidden rounded-xl border bg-paper shadow-xs lg:min-h-0">
          <div className="border-b bg-card/60 px-4 py-1.5 text-xs text-muted-foreground">
            {text.length.toLocaleString()} characters · {shownSpans.length} of {spans.length} mentions found
          </div>
          <div ref={docRef} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:px-10">
            <article className="mx-auto max-w-[72ch] whitespace-pre-wrap break-words font-serif text-[15px] leading-7">
              <ReplayText text={text} spans={shownSpans} last={lastSpan} />
            </article>
          </div>
        </div>

        {/* pipeline + graph + log */}
        <div className="grid min-h-0 gap-3 lg:grid-rows-[auto_minmax(0,1fr)_minmax(0,0.7fr)]">
          <ol className="grid grid-cols-1 gap-1 rounded-xl border bg-card p-3 shadow-xs sm:grid-cols-2">
            {STAGES.map((st, i) => {
              const state = i < stageIdx || finished ? "done" : i === stageIdx ? "active" : "todo"
              return (
                <li key={st.key} className={cn("flex items-center gap-2 text-xs", state === "todo" && "text-muted-foreground/60")}>
                  {state === "done" ? (
                    <Check className="size-3.5 text-emerald-600" />
                  ) : state === "active" ? (
                    <Loader2 className="size-3.5 animate-spin text-primary" />
                  ) : (
                    <span className="size-3.5 rounded-full border" />
                  )}
                  <span className={cn(state === "active" && "font-medium")}>
                    {st.label}
                    {st.key === "validate" && i <= stageIdx && verified >= run.entities.length / 2 && <span className="text-muted-foreground"> · {verified} verbatim</span>}
                  </span>
                </li>
              )
            })}
          </ol>

          <div ref={graphRef} className="relative min-h-[280px] overflow-hidden rounded-xl border bg-card shadow-xs">
            <ForceGraph2D
              ref={fg}
              width={size.w}
              height={size.h}
              graphData={graphData}
              cooldownTicks={120}
              nodeRelSize={5}
              nodeColor={(n) => typeStyle(n.type).node}
              nodeLabel={(n) => `${n.name} (${n.type})`}
              linkColor={(l) => relStyle(l.type).hex}
              linkWidth={1.6}
              linkDirectionalArrowLength={4}
              linkDirectionalArrowRelPos={0.9}
              linkDirectionalParticles={finished ? 0 : 1}
              linkDirectionalParticleWidth={2}
              nodeCanvasObjectMode={() => "after"}
              nodeCanvasObject={(n, ctx, k) => {
                if (k < 1.1 && graphData.nodes.length > 25) return
                ctx.font = `${10 / k}px sans-serif`
                ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--muted-foreground")
                ctx.textAlign = "center"
                ctx.fillText(n.name.length > 28 ? n.name.slice(0, 27) + "…" : n.name, n.x, n.y + 10 / k + 4)
              }}
            />
            {finished && (
              <Link to={`/runs/${runId}/graph`} className="absolute bottom-2 right-2 rounded-md border bg-background/90 px-2 py-1 text-xs font-medium hover:bg-accent">
                Open full graph →
              </Link>
            )}
          </div>

          <div className="scroll-thin min-h-[160px] overflow-y-auto rounded-xl border bg-card p-2 font-mono text-[11.5px] shadow-xs">
            {log.length === 0 && <div className="p-2 text-muted-foreground">Reading document…</div>}
            {log.map((e, i) => (
              <LogLine key={`${e.t}-${i}`} e={e} byId={run.byId} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function LogLine({ e, byId }) {
  if (e.kind === "mention") {
    const en = e.span.entity
    return (
      <div className="flex gap-2 px-1 py-0.5">
        <span className="w-20 shrink-0" style={{ color: typeStyle(en.entity_type).node }}>{typeStyle(en.entity_type).label}</span>
        <span className="min-w-0 truncate">{en.canonical_name}</span>
      </div>
    )
  }
  if (e.kind === "merge") {
    return (
      <div className="flex gap-2 px-1 py-0.5 text-muted-foreground">
        <span className="w-20 shrink-0">merge</span>
        <span className="min-w-0 truncate">{e.entity.aliases.slice(0, 3).map((a) => `"${a}"`).join(", ")} → {e.entity.canonical_name}</span>
      </div>
    )
  }
  const r = e.rel
  return (
    <div className="flex gap-2 px-1 py-0.5">
      <span className="w-20 shrink-0" style={{ color: relStyle(r.relationship_type).hex }}>relation</span>
      <span className="min-w-0 truncate">
        {byId.get(r.source_entity_id)?.canonical_name || "?"} <b>{relStyle(r.relationship_type).label}</b> {byId.get(r.target_entity_id)?.canonical_name || "?"}
      </span>
    </div>
  )
}

function ReplayText({ text, spans, last }) {
  const nodes = []
  let pos = 0
  for (const s of spans) {
    if (s.start < pos) continue
    if (s.start > pos) nodes.push(text.slice(pos, s.start))
    nodes.push(
      <mark
        key={s.start}
        data-at={s.start}
        title={`${s.entity.canonical_name} (${s.entity.entity_type})`}
        className={cn("rounded-sm px-0.5 text-inherit transition-colors duration-500", typeStyle(s.entity.entity_type).mark, s === last && "ring-2 ring-primary")}
      >
        {text.slice(s.start, s.end)}
      </mark>
    )
    pos = s.end
  }
  nodes.push(text.slice(pos))
  return nodes
}

export default function Replay() {
  const { runId } = useParams()
  const run = useRun(runId)
  const doc = useApi(`/api/runs/${runId}/document`)

  return (
    <RunGate runId={runId} run={run} fullBleed>
      <div className="flex h-full min-h-0 flex-col">
        <div className="shrink-0 px-4 pt-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <div className="min-w-0 truncate text-sm font-semibold">{run.summary?.source_name || runId}</div>
            <RunNav runId={runId} counts={{ entities: run.entities.length, relationships: run.relationships.length }} className="border-b-0" />
          </div>
          <div className="border-b" />
        </div>
        {doc.error ? (
          <div className="p-6"><ErrorNote error={doc.error} /></div>
        ) : doc.loading || run.loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Loading run…</div>
        ) : (
          <ReplayBody key={runId} runId={runId} run={run} text={doc.data?.document || ""} />
        )}
      </div>
    </RunGate>
  )
}
