import { useState } from "react"
import { fmtPct } from "@/lib/entities"

const W = 1000
const H = 230
const PAD = { l: 40, r: 16, t: 14, b: 26 }

/** Line chart of evalkit headline metrics over successive evaluations. rows are history entries, series [{key,label,color}]. */
export default function TrendChart({ rows, series }) {
  const [hover, setHover] = useState(null)
  const n = rows.length
  const x = (i) => PAD.l + (n <= 1 ? (W - PAD.l - PAD.r) / 2 : (i / (n - 1)) * (W - PAD.l - PAD.r))
  const y = (v) => PAD.t + (1 - v) * (H - PAD.t - PAD.b)

  const onMove = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1))
    setHover(Math.max(0, Math.min(n - 1, isNaN(i) ? 0 : i)))
  }

  const hovered = hover != null ? rows[hover] : null

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Metric trend across evaluations"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-border" strokeDasharray={t ? "3 4" : undefined} />
            <text x={PAD.l - 8} y={y(t) + 3.5} textAnchor="end" className="fill-muted-foreground" fontSize="10">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        {n > 1 && (
          <>
            <text x={PAD.l} y={H - 6} className="fill-muted-foreground" fontSize="10">
              oldest
            </text>
            <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-muted-foreground" fontSize="10">
              latest
            </text>
          </>
        )}
        {series.map((s) => {
          const pts = rows.map((r, i) => [i, r[s.key]]).filter(([, v]) => v != null)
          if (!pts.length) return null
          const d = pts.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
          return (
            <g key={s.key}>
              {pts.length > 1 && <path d={d} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
              {pts.map(([i, v]) => (
                <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 4.5 : 3} fill="var(--card)" stroke={s.color} strokeWidth="2" />
              ))}
            </g>
          )
        })}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" className="text-muted-foreground/50" />}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-lg border bg-popover p-2.5 text-xs shadow-lg"
          style={{ left: `clamp(0%, calc(${(x(hover) / W) * 100}% + 10px), calc(100% - 11rem))` }}
        >
          <div className="mb-1 font-medium">{hovered.eval_id || hovered.timestamp}</div>
          <div className="mb-1.5 font-mono text-[10px] text-muted-foreground">
            {hovered.git_sha || "no sha"} · {hovered.backend || "?"} · {hovered.n_docs ?? "?"} docs
          </div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="tnum font-medium">{fmtPct(hovered[s.key])}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
