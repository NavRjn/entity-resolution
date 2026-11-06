import { useParams, useSearchParams } from "react-router-dom"
import { useCallback, useEffect, useMemo, useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeRaw from "rehype-raw"
import rehypeSanitize from "rehype-sanitize"
import { ChevronLeft, ChevronRight, Search } from "lucide-react"
import { Group, Panel, Separator } from "react-resizable-panels"

import EntityInspector from "@/components/EntityInspector"
import RunGate from "@/components/RunGate"
import RunNav from "@/components/RunNav"
import { ErrorNote } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { useApi } from "@/lib/api"
import { TYPE_ORDER, anchoredCitations, typeKey, typeStyle } from "@/lib/entities"
import { useRun } from "@/lib/useRun"
import { cn } from "@/lib/utils"

/* ----------------------------- legacy (name-matching) rendering -----------------------------
   Used only for runs without anchored citations (old legacy runs), where offsets do not exist. */

function detectFormat(content = "") {
  if (/<(html|body|div|p|span|table|h1|h2|h3|section|article)[\s>]/i.test(content)) return "html"
  if (/^#|```|\*\*|^-|^\d+\.|\[.*\]\(.*\)/m.test(content)) return "markdown"
  return "text"
}

function escapeRegExp(str = "") {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function highlightByName(text, entities, onEntityClick) {
  const names = entities.map((e) => e?.canonical_name).filter(Boolean).sort((a, b) => b.length - a.length)
  if (!text || !names.length) return text
  const pattern = new RegExp(names.map(escapeRegExp).join("|"), "gi")
  const nodes = []
  let last = 0
  let m
  let i = 0
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index))
    const name = names.find((n) => n.toLowerCase() === m[0].toLowerCase()) || m[0]
    nodes.push(
      <mark
        key={`${name}-${i++}`}
        data-entity={name.toLowerCase()}
        className="cursor-pointer rounded bg-yellow-200 px-1 hover:bg-yellow-300 dark:bg-yellow-500/30"
        onClick={() => onEntityClick(name)}
      >
        {m[0]}
      </mark>
    )
    last = pattern.lastIndex
  }
  nodes.push(text.slice(last))
  return nodes
}

function LegacyDocument({ text, entities, targetName }) {
  const format = useMemo(() => detectFormat(text), [text])
  const scrollTo = useCallback((name) => {
    const el = document.querySelector(`[data-entity="${String(name).toLowerCase()}"]`)
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" })
  }, [])
  useEffect(() => {
    if (targetName) setTimeout(() => scrollTo(targetName), 300)
  }, [targetName, scrollTo])

  const body =
    format === "markdown" ? (
      <ReactMarkdown
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{ p: ({ children }) => <p>{highlightByName(String(children), entities, scrollTo)}</p> }}
      >
        {text}
      </ReactMarkdown>
    ) : (
      <div className="whitespace-pre-wrap">{highlightByName(text, entities, scrollTo)}</div>
    )
  return <div className="prose prose-slate max-w-none text-left leading-7">{body}</div>
}

/* ----------------------------- citation-based rendering ----------------------------- */

/** Non-overlapping, validated highlight ranges: [{start, end, entity, cite}] sorted by position. */
function buildSpans(text, entities, range) {
  const all = []
  for (const entity of entities) {
    for (const c of anchoredCitations(entity)) {
      if (c.end_char <= text.length && text.slice(c.start_char, c.end_char) === c.quote) {
        all.push({ start: c.start_char, end: c.end_char, entity, cite: c.index })
      }
    }
  }
  all.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start))
  const spans = []
  let edge = -1
  for (const s of all) {
    if (s.start >= edge) {
      spans.push(s)
      edge = s.end
    }
  }
  if (!range) return spans
  const [rs, re] = range
  return [...spans.filter((s) => s.end <= rs || s.start >= re), { start: rs, end: re, range: true }].sort(
    (a, b) => a.start - b.start
  )
}

function CitedText({ text, spans, selected, onSelect }) {
  const nodes = []
  let pos = 0
  spans.forEach((s, i) => {
    if (s.start > pos) nodes.push(text.slice(pos, s.start))
    if (s.range) {
      nodes.push(
        <mark key={`r${i}`} id="span-target" className="rounded bg-yellow-200 px-0.5 ring-2 ring-yellow-500 dark:bg-yellow-500/30">
          {text.slice(s.start, s.end)}
        </mark>
      )
    } else {
      const isSel = selected?.entityId === s.entity.entity_id
      nodes.push(
        <mark
          key={`${s.entity.entity_id}-${s.cite}`}
          id={`cite-${s.entity.entity_id}-${s.cite}`}
          data-entity-id={s.entity.entity_id}
          title={`${s.entity.canonical_name} (${s.entity.entity_type})`}
          onClick={() => onSelect(s.entity.entity_id, s.cite)}
          className={cn(
            "cursor-pointer rounded-sm px-0.5 text-inherit transition",
            typeStyle(s.entity.entity_type).mark,
            isSel && "ring-2 ring-foreground/70",
            isSel && selected.cite === s.cite && "ring-offset-1 ring-offset-paper"
          )}
        >
          {text.slice(s.start, s.end)}
        </mark>
      )
    }
    pos = s.end
  })
  nodes.push(text.slice(pos))
  return <div className="whitespace-pre-wrap break-words text-left">{nodes}</div>
}

function useMediaQuery(query) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [query])
  return match
}

/* ----------------------------- page ----------------------------- */

export default function Document() {
  const { runId } = useParams()
  const [params, setParams] = useSearchParams()
  const entityParam = params.get("entity")
  const citeParam = Number(params.get("cite") ?? 0)
  const spanParam = params.get("span")
  const wide = useMediaQuery("(min-width: 1024px)")

  const run = useRun(runId)
  const doc = useApi(`/api/runs/${runId}/document`)
  const text = doc.data?.document || ""
  const entities = run.entities

  const [filter, setFilter] = useState("")
  const [hidden, setHidden] = useState(() => new Set())

  const range = useMemo(() => {
    const m = /^(\d+)-(\d+)$/.exec(spanParam || "")
    return m ? [Number(m[1]), Number(m[2])] : null
  }, [spanParam])

  const allSpans = useMemo(() => buildSpans(text, entities, range), [text, entities, range])
  const spans = useMemo(() => allSpans.filter((s) => s.range || !hidden.has(typeKey(s.entity.entity_type))), [allSpans, hidden])
  const hasCitations = allSpans.some((s) => !s.range)

  // ?entity= may be an entity_id (new links) or a name (old links / legacy runs)
  const selectedEntity = useMemo(() => {
    if (!entityParam) return null
    const q = entityParam.toLowerCase()
    return entities.find((e) => e.entity_id === entityParam) || entities.find((e) => e.canonical_name?.toLowerCase() === q) || null
  }, [entities, entityParam])
  const selectedCites = useMemo(
    () =>
      selectedEntity
        ? anchoredCitations(selectedEntity).filter((c) => allSpans.some((s) => s.entity?.entity_id === selectedEntity.entity_id && s.cite === c.index))
        : [],
    [selectedEntity, allSpans]
  )
  const selected = selectedEntity ? { entityId: selectedEntity.entity_id, cite: citeParam } : null

  const select = useCallback((entityId, cite = 0) => setParams({ entity: entityId, cite: String(cite) }, { replace: true }), [setParams])
  const selectEntity = (id) => {
    const e = run.byId.get(id)
    if (e) select(id, anchoredCitations(e)[0]?.index ?? 0)
  }

  // scroll to the requested citation / range once the highlights exist
  useEffect(() => {
    if (doc.loading || run.loading || !hasCitations) return
    const target = range
      ? document.getElementById("span-target")
      : selectedEntity && (document.getElementById(`cite-${selectedEntity.entity_id}-${citeParam}`) || document.querySelector(`[data-entity-id="${selectedEntity.entity_id}"]`))
    if (target) setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "center" }), 150)
  }, [doc.loading, run.loading, hasCitations, selectedEntity, citeParam, range])

  const step = (delta) => {
    if (!selectedCites.length) return
    const at = Math.max(0, selectedCites.findIndex((c) => c.index === citeParam))
    select(selectedEntity.entity_id, selectedCites[(at + delta + selectedCites.length) % selectedCites.length].index)
  }

  const toggleType = (t) =>
    setHidden((h) => {
      const n = new Set(h)
      if (n.has(t)) n.delete(t)
      else n.add(t)
      return n
    })

  const counts = useMemo(() => {
    const c = {}
    for (const e of entities) c[typeKey(e.entity_type)] = (c[typeKey(e.entity_type)] || 0) + 1
    return c
  }, [entities])

  const visible = entities.filter((e) => !hidden.has(typeKey(e.entity_type)) && e.canonical_name?.toLowerCase().includes(filter.toLowerCase()))

  /* ---- panes ---- */

  const outline = (
    <div className="flex h-full min-h-0 flex-col rounded-xl border bg-card shadow-xs">
      <div className="space-y-2 border-b p-3">
        <div className="relative">
          <Search className="absolute left-2 top-2 size-3.5 text-muted-foreground" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter entities…"
            aria-label="Filter entities"
            className="h-7 w-full rounded-md border bg-background pl-7 pr-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </div>
        <div className="flex flex-wrap gap-1" aria-label="Show highlights by type">
          {TYPE_ORDER.filter((t) => counts[t]).map((t) => (
            <button
              key={t}
              onClick={() => toggleType(t)}
              aria-pressed={!hidden.has(t)}
              className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition", hidden.has(t) ? "text-muted-foreground line-through opacity-60" : typeStyle(t).badge)}
            >
              {typeStyle(t).label} {counts[t]}
            </button>
          ))}
        </div>
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-1.5">
        {TYPE_ORDER.map((t) => {
          const list = visible.filter((e) => typeKey(e.entity_type) === t)
          if (!list.length) return null
          return (
            <div key={t} className="mb-2">
              <div className="sticky top-0 bg-card/95 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground backdrop-blur">{typeStyle(t).label}</div>
              {list.map((e) => (
                <button
                  key={e.entity_id}
                  onClick={() => select(e.entity_id, anchoredCitations(e)[0]?.index ?? 0)}
                  className={cn("flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[13px] hover:bg-accent", selectedEntity?.entity_id === e.entity_id && "bg-accent font-medium")}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: typeStyle(e.entity_type).node }} />
                    <span className="truncate">{e.canonical_name}</span>
                  </span>
                  <span className="tnum text-[11px] text-muted-foreground">{anchoredCitations(e).length}</span>
                </button>
              ))}
            </div>
          )
        })}
        {visible.length === 0 && <div className="p-4 text-center text-xs text-muted-foreground">No entities match</div>}
      </div>
    </div>
  )

  const reader = (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-xl border bg-paper shadow-xs">
      <div className="flex items-center justify-between gap-3 border-b bg-card/60 px-4 py-1.5 text-xs text-muted-foreground">
        <span>
          {doc.error ? "" : hasCitations ? `${allSpans.filter((s) => !s.range).length} highlighted citations. Click one to select its entity.` : "No anchored citations for this run: highlighting entities by name."}
        </span>
        {selectedEntity && selectedCites.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="tnum">Citation {Math.max(1, selectedCites.findIndex((c) => c.index === citeParam) + 1)} of {selectedCites.length}</span>
            <Button size="icon-xs" variant="outline" onClick={() => step(-1)} aria-label="Previous citation"><ChevronLeft /></Button>
            <Button size="icon-xs" variant="outline" onClick={() => step(1)} aria-label="Next citation"><ChevronRight /></Button>
          </span>
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        <div id="doc-scroll" className="scroll-thin h-full overflow-y-auto px-6 py-8 pr-8 sm:px-12">
          <article className="mx-auto max-w-[72ch] font-serif text-[15.5px] leading-7">
            {hasCitations ? <CitedText text={text} spans={spans} selected={selected} onSelect={select} /> : <LegacyDocument text={text} entities={entities} targetName={entityParam} />}
          </article>
        </div>
        {hasCitations && text.length > 0 && (
          <div className="pointer-events-none absolute inset-y-2 right-1 w-2.5 rounded-full bg-muted/60" aria-hidden>
            {spans.filter((s) => !s.range).map((s) => (
              <span
                key={`${s.entity.entity_id}-${s.cite}`}
                className="absolute inset-x-0 h-[3px] rounded-full"
                style={{ top: `${(s.start / text.length) * 100}%`, background: typeStyle(s.entity.entity_type).node, opacity: selected?.entityId === s.entity.entity_id ? 1 : 0.55 }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )

  const inspector = selectedEntity ? (
    <div className="scroll-thin h-full overflow-y-auto">
      <EntityInspector runId={runId} entity={selectedEntity} byId={run.byId} relationships={run.relationships} onSelect={selectEntity} onClose={() => setParams({}, { replace: true })} />
    </div>
  ) : (
    <div className="flex h-full items-center justify-center rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
      Select a highlight or an entity to see its citations and relationships.
    </div>
  )

  const sep = <Separator className="mx-1 w-1 rounded-full bg-transparent transition hover:bg-ring/40 data-[separator=active]:bg-ring/60" />

  return (
    <RunGate runId={runId} run={run} fullBleed>
      <div className="flex h-full min-h-0 flex-col">
        <div className="shrink-0 px-4 pt-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <div className="min-w-0 truncate text-sm font-semibold">{run.summary?.source_name || runId}</div>
            <RunNav runId={runId} counts={{ entities: entities.length, relationships: run.relationships.length }} className="border-b-0" />
          </div>
          <div className="border-b" />
        </div>

        {doc.error ? (
          <div className="p-6"><ErrorNote error={doc.error} /></div>
        ) : doc.loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Loading document…</div>
        ) : wide ? (
          <div className="min-h-0 flex-1 p-3 sm:px-6">
            <Group orientation="horizontal" className="h-full">
              <Panel id="outline" defaultSize="22%" minSize="14%">{outline}</Panel>
              {sep}
              <Panel id="reader" defaultSize="50%" minSize="30%">{reader}</Panel>
              {sep}
              <Panel id="inspector" defaultSize="28%" minSize="16%">{inspector}</Panel>
            </Group>
          </div>
        ) : (
          <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
            <div className="h-[55vh]">{reader}</div>
            {selectedEntity && <div>{inspector}</div>}
            <details className="rounded-xl border bg-card">
              <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Entities ({entities.length})</summary>
              <div className="h-80">{outline}</div>
            </details>
          </div>
        )}
      </div>
    </RunGate>
  )
}
