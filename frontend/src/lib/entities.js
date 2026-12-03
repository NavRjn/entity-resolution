/** Shared presentation helpers for entity types, relationship types and citations. */

/** One coherent palette: `badge`/`mark` are Tailwind classes, `node` is for canvas/SVG, `label` is display text. */
export const TYPE_STYLE = {
  company: {
    label: "Company",
    badge: "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30",
    mark: "bg-sky-100 hover:bg-sky-200 dark:bg-sky-500/25 dark:hover:bg-sky-500/40",
    node: "#0284c7",
  },
  person: {
    label: "Person",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30",
    mark: "bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-500/25 dark:hover:bg-emerald-500/40",
    node: "#059669",
  },
  agreement: {
    label: "Agreement",
    badge: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30",
    mark: "bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/25 dark:hover:bg-amber-500/40",
    node: "#d97706",
  },
  asset: {
    label: "Asset",
    badge: "bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-400/30",
    mark: "bg-violet-100 hover:bg-violet-200 dark:bg-violet-500/25 dark:hover:bg-violet-500/40",
    node: "#7c3aed",
  },
  other: {
    label: "Other",
    badge: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-200 dark:border-slate-400/30",
    mark: "bg-slate-200 hover:bg-slate-300 dark:bg-slate-500/30 dark:hover:bg-slate-500/45",
    node: "#64748b",
  },
}

export const TYPE_ORDER = ["person", "company", "agreement", "asset", "other"]

export const typeKey = (type) => {
  const t = (type || "").toLowerCase()
  return TYPE_STYLE[t] ? t : "other"
}

export const typeStyle = (type) => TYPE_STYLE[typeKey(type)]

/** Relationship types from the ontology, one colour each (`hex` for canvas/SVG, `badge` for chips). */
export const REL_STYLE = {
  controls: {
    label: "controls",
    hex: "#ea580c",
    badge: "bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-500/15 dark:text-orange-200 dark:border-orange-400/30",
  },
  participates_in: {
    label: "participates in",
    hex: "#4f46e5",
    badge: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-400/30",
  },
  represents: {
    label: "represents",
    hex: "#0891b2",
    badge: "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-200 dark:border-cyan-400/30",
  },
  transfers_to: {
    label: "transfers to",
    hex: "#16a34a",
    badge: "bg-green-50 text-green-800 border-green-200 dark:bg-green-500/15 dark:text-green-200 dark:border-green-400/30",
  },
  governs: {
    label: "governs",
    hex: "#9333ea",
    badge: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-200 dark:border-purple-400/30",
  },
  related_to: {
    label: "related to",
    hex: "#64748b",
    badge: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-200 dark:border-slate-400/30",
  },
}

export const REL_ORDER = Object.keys(REL_STYLE)

export const relStyle = (type) =>
  REL_STYLE[(type || "").toLowerCase()] || {
    label: (type || "unknown").replace(/_/g, " "),
    hex: "#94a3b8",
    badge: REL_STYLE.related_to.badge,
  }

/** Citations that point at a real range of the document text (docling placeholders and legacy zeros are excluded). */
export function anchoredCitations(entity) {
  return (entity.citations || [])
    .map((c, index) => ({ ...c, index }))
    .filter((c) => c.end_char > c.start_char)
}

/** Non-overlapping, validated highlight ranges: [{start, end, entity, cite}] sorted by position. */
export function buildSpans(text, entities, range) {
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

export function citationLabel(c) {
  if (c.match === "verbatim") return "exact quote"
  if (c.match === "name_search") return "name match"
  if (c.match === "cooccurrence") return "co-mentioned"
  return c.match || ""
}

/** Link to the document view positioned at an entity's n-th citation. */
export function citationLink(runId, entity, index = 0) {
  return `/runs/${runId}/document?entity=${encodeURIComponent(entity.entity_id)}&cite=${index}`
}

/** Link to the document view highlighting an arbitrary character range (relationship evidence). */
export function spanLink(runId, c) {
  return `/runs/${runId}/document?span=${c.start_char}-${c.end_char}`
}

/* ------------------------------ formatting ------------------------------ */

export const fmtCost = (v) => (v == null ? "–" : v < 0.01 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`)
export const fmtSecs = (v) => (v == null ? "–" : v < 60 ? `${v.toFixed(1)}s` : `${Math.floor(v / 60)}m ${Math.round(v % 60)}s`)
export const fmtPct = (v) => (v == null ? "–" : `${(v * 100).toFixed(1)}%`)

/** Run ids look like 20261106_135951[_batch__doc]; manifest created_at is preferred when present. */
export function runDate(run) {
  if (run.created_at) return new Date(run.created_at)
  const m = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(run.run_id || "")
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null
}

export function fmtDate(d) {
  if (!d || isNaN(d)) return "–"
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
}

/** Eval batch id for runs named <batch>__<doc> (e.g. 20261106_135951_ler_relpass__ler-0010); null for single runs. */
export function batchOf(runId) {
  const i = (runId || "").indexOf("__")
  return i > 0 ? runId.slice(0, i) : null
}

/** { type: count } over a list of entities (types normalised to the ontology). */
export function countTypes(entities) {
  const out = {}
  for (const e of entities || []) out[typeKey(e.entity_type)] = (out[typeKey(e.entity_type)] || 0) + 1
  return out
}
