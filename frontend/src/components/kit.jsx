import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { TYPE_ORDER, relStyle, typeKey, typeStyle } from "@/lib/entities"

export function PageHeader({ eyebrow, title, description, actions, className }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{eyebrow}</div>}
        <h1 className="truncate text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatTile({ label, value, hint, spark, className }) {
  return (
    <div className={cn("rounded-xl border bg-card p-4 shadow-xs", className)}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-end justify-between gap-3">
        <div className="tnum text-2xl font-semibold tracking-tight">{value}</div>
        {spark && <Sparkline values={spark} />}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

/** Inline-SVG sparkline; null/undefined points are skipped. */
export function Sparkline({ values, width = 84, height = 28, className }) {
  const pts = (values || []).map((v, i) => [i, v]).filter(([, v]) => v != null)
  if (pts.length < 2) return null
  const max = Math.max(...pts.map(([, v]) => v))
  const min = Math.min(...pts.map(([, v]) => v))
  const span = max - min || 1
  const x = (i) => (i / (values.length - 1)) * (width - 4) + 2
  const y = (v) => height - 3 - ((v - min) / span) * (height - 6)
  const d = pts.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")
  const [li, lv] = pts[pts.length - 1]
  return (
    <svg width={width} height={height} className={cn("text-primary", className)} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" opacity="0.8" />
      <circle cx={x(li)} cy={y(lv)} r="2.2" fill="currentColor" />
    </svg>
  )
}

export function TypeBadge({ type, className }) {
  const s = typeStyle(type)
  return (
    <Badge variant="outline" className={cn("rounded-md font-medium", s.badge, className)}>
      {s.label}
    </Badge>
  )
}

export function RelBadge({ type, className }) {
  const s = relStyle(type)
  return (
    <Badge variant="outline" className={cn("rounded-md font-medium", s.badge, className)}>
      {s.label}
    </Badge>
  )
}

/** Stacked horizontal bar of entity types: counts is { type: n }. */
export function TypeBar({ counts, className, height = 6 }) {
  const total = Object.values(counts || {}).reduce((a, b) => a + b, 0)
  if (!total) return <div className={cn("rounded-full bg-muted", className)} style={{ height }} />
  const title = TYPE_ORDER.filter((t) => counts[t]).map((t) => `${typeStyle(t).label} ${counts[t]}`).join(" · ")
  return (
    <div className={cn("flex overflow-hidden rounded-full bg-muted", className)} style={{ height }} title={title}>
      {TYPE_ORDER.filter((t) => counts[t]).map((t) => (
        <div key={t} style={{ width: `${(counts[t] / total) * 100}%`, background: typeStyle(t).node }} />
      ))}
    </div>
  )
}

export function countTypes(entities) {
  const out = {}
  for (const e of entities || []) out[typeKey(e.entity_type)] = (out[typeKey(e.entity_type)] || 0) + 1
  return out
}

export function TypeLegend({ counts, className }) {
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {TYPE_ORDER.filter((t) => counts?.[t]).map((t) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: typeStyle(t).node }} />
          {typeStyle(t).label} <span className="tnum font-medium text-foreground">{counts[t]}</span>
        </span>
      ))}
    </div>
  )
}

export function StatusPill({ status }) {
  const map = {
    completed: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/30",
    failed: "bg-red-50 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-200 dark:border-red-400/30",
    pending: "bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-400/30",
  }
  return (
    <Badge variant="outline" className={cn("rounded-md capitalize", map[status] || "")}>
      <span className={cn("size-1.5 rounded-full bg-current", status === "pending" && "animate-pulse")} />
      {status || "unknown"}
    </Badge>
  )
}

export function EmptyState({ icon: Icon, title, children, action, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center", className)}>
      {Icon && (
        <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </div>
      )}
      <div className="font-medium">{title}</div>
      {children && <p className="mt-1 max-w-md text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Skeleton({ className }) {
  return <div className={cn("animate-pulse rounded-md bg-muted", className)} />
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-72" />
    </div>
  )
}

export function ErrorNote({ error }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
      {error?.message || String(error)}
    </div>
  )
}
