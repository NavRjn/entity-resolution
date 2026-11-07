import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import ForceGraph2D from "react-force-graph-2d"
import { useParams } from "react-router-dom"
import { Download, Maximize2, Search } from "lucide-react"

import EntityInspector from "@/components/EntityInspector"
import RunGate from "@/components/RunGate"
import RunNav from "@/components/RunNav"
import { Button } from "@/components/ui/button"
import { TYPE_ORDER, REL_ORDER, relStyle, typeKey, typeStyle } from "@/lib/entities"
import { useRun } from "@/lib/useRun"
import { cn } from "@/lib/utils"

const NODE_W = 190
const NODE_H = 30
const MAX_ROWS = 30
const COL_GAP = 150

/** Callback-ref sizing: the container only exists after the run has loaded, so an effect on a plain ref would never attach. */
function useElementSize() {
  const [el, setEl] = useState(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, size, el]
}

/** Resolved theme colours for canvas drawing, refreshed when the light/dark class flips. */
function usePalette() {
  const read = () => {
    const s = getComputedStyle(document.documentElement)
    const v = (n) => s.getPropertyValue(n).trim()
    return { fg: v("--foreground"), card: v("--card"), border: v("--border"), muted: v("--muted-foreground"), bg: v("--background") }
  }
  const [p, setP] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setP(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => mo.disconnect()
  }, [])
  return p
}

/** Point where the ray from a node's centre toward (tx,ty) leaves its rectangle. */
function rectEdge(cx, cy, tx, ty) {
  const dx = tx - cx
  const dy = ty - cy
  if (!dx && !dy) return { x: cx, y: cy }
  const t = Math.min(dx ? NODE_W / 2 / Math.abs(dx) : Infinity, dy ? NODE_H / 2 / Math.abs(dy) : Infinity)
  return { x: cx + dx * t, y: cy + dy * t }
}

/** Nodes per type column, ordered to shorten edges: degree first, then a few barycentre sweeps over neighbours. */
function orderColumns(nodes, rels, ROWS) {
  const byType = new Map()
  for (const t of TYPE_ORDER) byType.set(t, nodes.filter((n) => n.type === t).sort((a, b) => b.deg - a.deg || a.name.localeCompare(b.name)))
  const nbrs = new Map(nodes.map((n) => [n.id, []]))
  for (const r of rels) {
    nbrs.get(r.source_entity_id)?.push(r.target_entity_id)
    nbrs.get(r.target_entity_id)?.push(r.source_entity_id)
  }
  const rank = new Map()
  const reindex = () => byType.forEach((list) => list.forEach((n, i) => rank.set(n.id, list.length > 1 ? (i % ROWS) / Math.min(ROWS - 1, list.length - 1) : 0.5)))
  reindex()
  for (let pass = 0; pass < 4; pass++) {
    for (const t of pass % 2 ? [...TYPE_ORDER].reverse() : TYPE_ORDER) {
      const list = byType.get(t)
      const bary = new Map(list.map((n) => {
        const ns = nbrs.get(n.id) || []
        return [n.id, ns.length ? ns.reduce((a, id) => a + (rank.get(id) ?? 0.5), 0) / ns.length : null]
      }))
      list.sort((a, b) => {
        const x = bary.get(a.id)
        const y = bary.get(b.id)
        if (x == null && y == null) return b.deg - a.deg
        if (x == null) return 1
        if (y == null) return -1
        return x - y || b.deg - a.deg
      })
      list.forEach((n, i) => rank.set(n.id, list.length > 1 ? (i % ROWS) / Math.min(ROWS - 1, list.length - 1) : 0.5))
    }
  }
  return byType
}

/** Spread edge ends along the facing side of each node (left/right, or top/bottom within a column) so edges do not pile up on one point. */
/** Rows per column that make the whole layout best fill a canvas of the given width/height aspect. */
function pickRows(nodes, aspect) {
  const counts = TYPE_ORDER.map((t) => nodes.filter((n) => n.type === t).length).filter(Boolean)
  if (!counts.length) return 12
  const tallest = Math.max(...counts)
  let best = { rows: Math.min(tallest, 12), k: -1 }
  for (let rows = 4; rows <= Math.min(MAX_ROWS, Math.max(4, tallest)); rows++) {
    const width = counts.reduce((a, n) => a + Math.ceil(n / rows) * (NODE_W + 30), 0) + (counts.length - 1) * COL_GAP
    const height = Math.min(rows, tallest) * (NODE_H + 20)
    const k = Math.min(aspect / width, 1 / height)
    if (k >= best.k) best = { rows, k }
  }
  return best.rows
}

function assignPorts(nodes, links) {
  const pos = new Map(nodes.map((n) => [n.id, n]))
  const ends = new Map() // "id|side" -> [{link, end, otherY}]
  const put = (id, side, entry) => {
    const k = id + "|" + side
    ends.set(k, [...(ends.get(k) || []), entry])
  }
  const sideOf = (n, o) => (o.x < n.x - 1 ? "l" : o.x > n.x + 1 ? "r" : o.y > n.y ? "b" : "t")
  for (const l of links) {
    const s = pos.get(l.source)
    const t = pos.get(l.target)
    put(s.id, sideOf(s, t), { l, end: "s", other: t })
    put(t.id, sideOf(t, s), { l, end: "t", other: s })
  }
  for (const [k, list] of ends) {
    const side = k.slice(k.lastIndexOf("|") + 1)
    list.sort((a, b) => (side === "t" || side === "b" ? a.other.x - b.other.x : a.other.y - b.other.y))
    list.forEach((e, i) => {
      e.l[e.end === "s" ? "sPort" : "tPort"] = { side, f: (i + 0.5) / list.length - 0.5 }
    })
  }
}

function portPoint(n, port) {
  if (port.side === "l") return { x: n.x - NODE_W / 2, y: n.y + port.f * (NODE_H - 8) }
  if (port.side === "r") return { x: n.x + NODE_W / 2, y: n.y + port.f * (NODE_H - 8) }
  return { x: n.x + port.f * (NODE_W - 50), y: n.y + (port.side === "b" ? NODE_H / 2 : -NODE_H / 2) }
}

export default function GraphView() {
  const { runId } = useParams()
  const run = useRun(runId)
  const fgRef = useRef()
  const [setWrap, size, wrapEl] = useElementSize()
  const pal = usePalette()

  const [layout, setLayout] = useState("layered")
  const [hiddenTypes, setHiddenTypes] = useState(() => new Set())
  const [hiddenRels, setHiddenRels] = useState(() => new Set())
  const [hideIsolated, setHideIsolated] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [hoverId, setHoverId] = useState(null)
  const [query, setQuery] = useState("")

  const toggle = (setter) => (k) =>
    setter((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })

  const relCounts = useMemo(() => {
    const c = {}
    for (const r of run.relationships) c[r.relationship_type] = (c[r.relationship_type] || 0) + 1
    return c
  }, [run.relationships])

  /** Filtered graph; fresh objects each time because the force engine mutates nodes and links. */
  const aspect = Math.round((size.w / Math.max(size.h, 1)) * 4) / 4 // quantised so small resizes do not re-lay-out
  const { data, columns } = useMemo(() => {
    const links0 = run.relationships.filter((r) => !hiddenRels.has(r.relationship_type) && run.byId.has(r.source_entity_id) && run.byId.has(r.target_entity_id))
    const touched = new Set(links0.flatMap((r) => [r.source_entity_id, r.target_entity_id]))
    const ents = run.entities.filter((e) => !hiddenTypes.has(typeKey(e.entity_type)) && (!hideIsolated || touched.has(e.entity_id)))
    const keep = new Set(ents.map((e) => e.entity_id))

    const nodes = ents.map((e) => ({ id: e.entity_id, name: e.canonical_name, type: typeKey(e.entity_type), deg: run.degree.get(e.entity_id) || 0 }))
    const cols = []
    const edgesKept = links0.filter((r) => keep.has(r.source_entity_id) && keep.has(r.target_entity_id))
    if (layout === "layered") {
      const ROWS = pickRows(nodes, aspect)
      const order = orderColumns(nodes, edgesKept, ROWS)
      let cursor = 0
      for (const t of TYPE_ORDER) {
        const list = order.get(t) || []
        if (!list.length) continue
        const subs = Math.ceil(list.length / ROWS)
        list.forEach((n, i) => {
          n.x = n.fx = cursor + Math.floor(i / ROWS) * (NODE_W + 30)
          n.y = n.fy = (i % ROWS) * (NODE_H + 20)
        })
        cols.push({ type: t, x: cursor + ((subs - 1) * (NODE_W + 30)) / 2, count: list.length })
        cursor += subs * (NODE_W + 30) + COL_GAP
      }
    }

    const seen = new Map()
    const links = edgesKept.map((r) => {
      const pair = [r.source_entity_id, r.target_entity_id].sort().join("|")
      const k = seen.get(pair) || 0
      seen.set(pair, k + 1)
      return { source: r.source_entity_id, target: r.target_entity_id, type: r.relationship_type, nth: k }
    })
    if (layout === "layered") assignPorts(nodes, links)
    return { data: { nodes, links }, columns: cols }
  }, [run.entities, run.relationships, run.byId, run.degree, hiddenTypes, hiddenRels, hideIsolated, layout, aspect])

  const focusId = hoverId || selectedId
  const focus = useMemo(() => {
    if (!focusId) return null
    const s = new Set([focusId])
    for (const l of data.links) {
      const a = l.source.id ?? l.source
      const b = l.target.id ?? l.target
      if (a === focusId) s.add(b)
      if (b === focusId) s.add(a)
    }
    return s
  }, [focusId, data])

  /** Fit the real node rectangles (and column headers) to the canvas; zoomToFit only knows node centres. */
  const fit = useCallback(() => {
    const fg = fgRef.current
    const ns = data.nodes.filter((n) => n.x != null)
    if (!fg || !ns.length) return
    const x0 = Math.min(...ns.map((n) => n.x)) - NODE_W / 2 - 24
    const x1 = Math.max(...ns.map((n) => n.x)) + NODE_W / 2 + 24
    const y0 = Math.min(...ns.map((n) => n.y)) - NODE_H / 2 - 104
    const y1 = Math.max(...ns.map((n) => n.y)) + NODE_H / 2 + 36
    const k = Math.min(size.w / (x1 - x0), size.h / (y1 - y0), 2)
    fg.centerAt((x0 + x1) / 2, (y0 + y1) / 2, 400)
    fg.zoom(k, 400)
  }, [data, size.w, size.h])

  // configure forces and re-fit whenever the layout changes
  useEffect(() => {
    const fg = fgRef.current
    if (!fg) return
    fg.d3Force("charge")?.strength(layout === "force" ? -500 : 0)
    fg.d3Force("link")?.distance(layout === "force" ? 190 : 120).strength(layout === "force" ? 0.4 : 0)
    fg.d3ReheatSimulation?.()
    const t = setTimeout(fit, 350)
    return () => clearTimeout(t)
  }, [data, layout, fit, size.w, size.h])

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? run.entities.filter((e) => e.canonical_name?.toLowerCase().includes(q)).slice(0, 6) : []
  }, [query, run.entities])

  const focusNode = (id) => {
    setSelectedId(id)
    setQuery("")
    const n = data.nodes.find((x) => x.id === id)
    if (n && fgRef.current) {
      fgRef.current.centerAt(n.x, n.y, 500)
      fgRef.current.zoom(1.6, 500)
    }
  }

  const exportPng = () => {
    const canvas = wrapEl?.querySelector("canvas")
    if (!canvas) return
    const out = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height })
    const ctx = out.getContext("2d")
    ctx.fillStyle = pal.bg
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.drawImage(canvas, 0, 0)
    Object.assign(document.createElement("a"), { href: out.toDataURL("image/png"), download: `graph_${runId}.png` }).click()
  }

  /* ----------------------------- canvas painters ----------------------------- */

  const paintNode = (node, ctx, scale) => {
    const dim = focus && !focus.has(node.id)
    const sel = node.id === selectedId || node.id === hoverId
    const style = typeStyle(node.type)
    const x = node.x - NODE_W / 2
    const y = node.y - NODE_H / 2
    ctx.globalAlpha = dim ? 0.16 : 1
    ctx.beginPath()
    ctx.roundRect(x, y, NODE_W, NODE_H, 7)
    ctx.fillStyle = pal.card
    ctx.fill()
    ctx.lineWidth = sel ? 2.2 : 1
    ctx.strokeStyle = sel ? pal.fg : pal.border
    ctx.stroke()
    ctx.fillStyle = style.node
    ctx.beginPath()
    ctx.roundRect(x, y, 6, NODE_H, [7, 0, 0, 7])
    ctx.fill()
    if (scale > 0.35) {
      ctx.font = "500 11.5px 'Geist Variable', system-ui, sans-serif"
      ctx.textBaseline = "middle"
      ctx.textAlign = "left"
      ctx.fillStyle = pal.fg
      const room = NODE_W - 20 - (node.deg ? 24 : 0)
      let label = node.name
      if (ctx.measureText(label).width > room) {
        while (label.length > 1 && ctx.measureText(label + "…").width > room) label = label.slice(0, -1)
        label += "…"
      }
      ctx.fillText(label, x + 14, node.y + 0.5)
      if (node.deg) {
        ctx.font = "600 10px 'Geist Variable', system-ui, sans-serif"
        ctx.textAlign = "center"
        const bx = x + NODE_W - 14
        ctx.beginPath()
        ctx.arc(bx, node.y, 8.5, 0, 2 * Math.PI)
        ctx.fillStyle = style.node
        ctx.fill()
        ctx.fillStyle = "#fff"
        ctx.fillText(String(node.deg), bx, node.y + 0.5)
      }
    }
    ctx.globalAlpha = 1
  }

  const paintLink = (link, ctx, scale) => {
    const s = link.source
    const t = link.target
    if (s.x == null || t.x == null) return
    const color = relStyle(link.type).hex
    const lit = focus ? s.id === focusId || t.id === focusId : false
    const dim = focus && !lit
    const ported = layout === "layered" && link.sPort && link.tPort
    const pa = ported ? portPoint(s, link.sPort) : null
    const pb = ported ? portPoint(t, link.tPort) : null
    const dx = (pb ? pb.x : t.x) - (pa ? pa.x : s.x)
    const dy = (pb ? pb.y : t.y) - (pa ? pa.y : s.y)
    const len = Math.hypot(dx, dy) || 1
    const sameColumn = ported && (link.sPort.side === "t" || link.sPort.side === "b")
    const curv = sameColumn ? Math.min(0.9, 90 / len + 0.1) : 0.12 + link.nth * 0.14
    const mx = ((pa ? pa.x : s.x) + (pb ? pb.x : t.x)) / 2
    const my = ((pa ? pa.y : s.y) + (pb ? pb.y : t.y)) / 2
    const cx = mx + (-dy / len) * len * curv
    const cy = my + (dx / len) * len * curv
    const a = pa || rectEdge(s.x, s.y, cx, cy)
    const b = pb || rectEdge(t.x, t.y, cx, cy)

    // many edges: keep them faint until a node is hovered or selected
    const dense = data.links.length > 30
    ctx.globalAlpha = dim ? 0.05 : lit ? 1 : dense ? Math.max(0.07, 1.3 / Math.sqrt(data.links.length)) : 0.55
    ctx.strokeStyle = color
    ctx.lineWidth = lit ? 2.2 : dense ? 1 : 1.4
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.quadraticCurveTo(cx, cy, b.x, b.y)
    ctx.stroke()

    const ang = Math.atan2(b.y - cy, b.x - cx)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(b.x, b.y)
    ctx.lineTo(b.x - 9 * Math.cos(ang - 0.4), b.y - 9 * Math.sin(ang - 0.4))
    ctx.lineTo(b.x - 9 * Math.cos(ang + 0.4), b.y - 9 * Math.sin(ang + 0.4))
    ctx.closePath()
    ctx.fill()

    if (!dim && (lit || scale > 0.9)) {
      const lx = 0.25 * a.x + 0.5 * cx + 0.25 * b.x
      const ly = 0.25 * a.y + 0.5 * cy + 0.25 * b.y
      const label = relStyle(link.type).label
      ctx.font = "500 9.5px 'Geist Variable', system-ui, sans-serif"
      const w = ctx.measureText(label).width + 8
      ctx.globalAlpha = 1
      ctx.fillStyle = pal.card
      ctx.beginPath()
      ctx.roundRect(lx - w / 2, ly - 7, w, 14, 5)
      ctx.fill()
      ctx.strokeStyle = color
      ctx.lineWidth = 0.8
      ctx.stroke()
      ctx.fillStyle = color
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(label, lx, ly + 0.5)
    }
    ctx.globalAlpha = 1
  }

  const paintColumns = (ctx) => {
    if (layout !== "layered") return
    ctx.font = "600 11px 'Geist Variable', system-ui, sans-serif"
    ctx.textAlign = "center"
    ctx.textBaseline = "alphabetic"
    ctx.fillStyle = pal.muted
    for (const c of columns) ctx.fillText(`${typeStyle(c.type).label.toUpperCase()}  ·  ${c.count}`, c.x, -NODE_H - 6)
  }

  const selected = selectedId ? run.byId.get(selectedId) : null
  const nodeCount = data.nodes.length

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

        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:px-6 lg:flex-row">
          <div ref={setWrap} className="relative min-h-[360px] min-w-0 flex-1 overflow-hidden rounded-xl border bg-card shadow-xs">
            {nodeCount === 0 ? (
              <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
                {run.relationships.length === 0 ? "No relationships were extracted for this run, so there is nothing to connect." : "No nodes match the current filters."}
              </div>
            ) : (
              <ForceGraph2D
                ref={fgRef}
                graphData={data}
                width={size.w}
                height={size.h}
                backgroundColor="rgba(0,0,0,0)"
                d3VelocityDecay={0.4}
                nodeRelSize={1}
                nodeLabel={() => ""}
                nodeCanvasObject={paintNode}
                nodePointerAreaPaint={(n, color, ctx) => {
                  ctx.fillStyle = color
                  ctx.fillRect(n.x - NODE_W / 2, n.y - NODE_H / 2, NODE_W, NODE_H)
                }}
                linkCanvasObjectMode={() => "replace"}
                linkCanvasObject={paintLink}
                onRenderFramePre={paintColumns}
                onNodeHover={(n) => setHoverId(n?.id ?? null)}
                onNodeClick={(n) => setSelectedId(n.id)}
                onBackgroundClick={() => setSelectedId(null)}
                cooldownTime={layout === "layered" ? 600 : 4000}
                enableNodeDrag={layout === "force"}
              />
            )}

            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border bg-card/95 p-0.5 shadow-xs backdrop-blur" role="tablist" aria-label="Layout">
                {[["layered", "Layered"], ["force", "Force"]].map(([k, label]) => (
                  <button key={k} role="tab" aria-selected={layout === k} onClick={() => setLayout(k)} className={cn("rounded-md px-2.5 py-1 text-xs font-medium", layout === k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {label}
                  </button>
                ))}
              </div>
              <Button size="sm" variant="outline" onClick={fit} className="bg-card/95"><Maximize2 /> Fit</Button>
              <Button size="sm" variant="outline" onClick={exportPng} className="bg-card/95"><Download /> PNG</Button>
            </div>
            <div className="pointer-events-none absolute bottom-2 left-3 rounded-md bg-card/90 px-2 py-1 text-[11px] text-muted-foreground backdrop-blur">
              {nodeCount} nodes · {data.links.length} edges
            </div>
          </div>

          <aside className="scroll-thin flex w-full shrink-0 flex-col gap-3 overflow-y-auto lg:w-80" aria-label="Graph controls">
            <div className="relative rounded-xl border bg-card p-3 shadow-xs">
              <div className="relative">
                <Search className="absolute left-2 top-2 size-3.5 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find an entity…"
                  aria-label="Find an entity"
                  className="h-7 w-full rounded-md border bg-background pl-7 pr-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                />
              </div>
              {matches.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {matches.map((e) => (
                    <li key={e.entity_id}>
                      <button
                        onClick={() => data.nodes.some((n) => n.id === e.entity_id) ? focusNode(e.entity_id) : setSelectedId(e.entity_id)}
                        className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-xs hover:bg-accent"
                      >
                        <span className="size-1.5 shrink-0 rounded-full" style={{ background: typeStyle(e.entity_type).node }} />
                        <span className="truncate">{e.canonical_name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-3 rounded-xl border bg-card p-3 text-xs shadow-xs">
              <div>
                <div className="mb-1.5 font-medium text-muted-foreground">Entity types</div>
                <div className="flex flex-wrap gap-1">
                  {TYPE_ORDER.map((t) => (
                    <button key={t} onClick={() => toggle(setHiddenTypes)(t)} aria-pressed={!hiddenTypes.has(t)} className={cn("inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-medium", hiddenTypes.has(t) ? "text-muted-foreground line-through opacity-60" : typeStyle(t).badge)}>
                      {typeStyle(t).label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 font-medium text-muted-foreground">Relationships</div>
                <div className="flex flex-wrap gap-1">
                  {REL_ORDER.concat(Object.keys(relCounts).filter((k) => !REL_ORDER.includes(k))).filter((k) => relCounts[k]).map((k) => (
                    <button key={k} onClick={() => toggle(setHiddenRels)(k)} aria-pressed={!hiddenRels.has(k)} className={cn("inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-medium", hiddenRels.has(k) ? "text-muted-foreground line-through opacity-60" : relStyle(k).badge)}>
                      {relStyle(k).label} <span className="tnum opacity-70">{relCounts[k]}</span>
                    </button>
                  ))}
                  {Object.keys(relCounts).length === 0 && <span className="text-muted-foreground">None extracted</span>}
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                <input type="checkbox" checked={hideIsolated} onChange={(e) => setHideIsolated(e.target.checked)} className="accent-[var(--primary)]" />
                Hide entities with no relationships
              </label>
            </div>

            {selected ? (
              <EntityInspector
                runId={runId}
                entity={selected}
                byId={run.byId}
                relationships={run.relationships}
                onClose={() => setSelectedId(null)}
                onSelect={(id) => (data.nodes.some((n) => n.id === id) ? focusNode(id) : setSelectedId(id))}
              />
            ) : (
              <p className="px-1 text-xs text-muted-foreground">Hover a node to trace its neighbourhood. Click it for citations and evidence.</p>
            )}
          </aside>
        </div>
      </div>
    </RunGate>
  )
}
