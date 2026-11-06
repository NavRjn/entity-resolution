import { Link } from "react-router-dom"
import { ArrowLeft, ArrowRight, ExternalLink, X } from "lucide-react"

import { RelBadge, TypeBadge } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { anchoredCitations, citationLabel, citationLink, spanLink } from "@/lib/entities"

/** Side panel for one entity: aliases, every citation, and incoming/outgoing relationships. */
export default function EntityInspector({ runId, entity, byId, relationships, onClose, onSelect }) {
  if (!entity) return null
  const cites = anchoredCitations(entity)
  const out = relationships.filter((r) => r.source_entity_id === entity.entity_id)
  const inc = relationships.filter((r) => r.target_entity_id === entity.entity_id)
  const name = (id) => byId.get(id)?.canonical_name || id

  const RelRow = ({ r, dir }) => {
    const other = dir === "out" ? r.target_entity_id : r.source_entity_id
    return (
      <li className="rounded-md border p-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {dir === "in" && <ArrowLeft className="size-3 text-muted-foreground" />}
          <RelBadge type={r.relationship_type} />
          {dir === "out" && <ArrowRight className="size-3 text-muted-foreground" />}
          <button onClick={() => onSelect?.(other)} className="min-w-0 truncate font-medium hover:underline">{name(other)}</button>
        </div>
        {r.citation?.quote && <div className="mt-1 line-clamp-2 text-[11px] text-muted-foreground">“{r.citation.quote.trim()}”</div>}
        {r.citation?.end_char > r.citation?.start_char && (
          <Link to={spanLink(runId, r.citation)} className="mt-1 inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
            Evidence in document <ExternalLink className="size-3" />
          </Link>
        )}
      </li>
    )
  }

  return (
    <aside className="flex min-w-0 flex-col rounded-xl border bg-card shadow-xs" aria-label="Entity details">
      <div className="flex items-start justify-between gap-2 border-b p-4">
        <div className="min-w-0">
          <TypeBadge type={entity.entity_type} />
          <h2 className="mt-1.5 break-words text-base font-semibold leading-snug">{entity.canonical_name}</h2>
          <div className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{entity.entity_id}</div>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="Close details" className="rounded-md p-1 text-muted-foreground hover:bg-accent">
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="scroll-thin max-h-[calc(100vh-18rem)] space-y-4 overflow-y-auto p-4 text-sm">
        {entity.aliases?.length > 0 && (
          <section>
            <h3 className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Also known as</h3>
            <div className="flex flex-wrap gap-1">
              {entity.aliases.map((a) => <span key={a} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">{a}</span>)}
            </div>
          </section>
        )}

        <section>
          <h3 className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Citations ({cites.length})</h3>
          {cites.length === 0 ? (
            <p className="text-xs text-muted-foreground">Not located in the document text.</p>
          ) : (
            <ul className="space-y-1.5">
              {cites.map((c) => (
                <li key={c.index}>
                  <Link to={citationLink(runId, entity, c.index)} className="block rounded-md border p-2 text-xs transition hover:bg-accent/50">
                    <span className="mb-0.5 flex items-center justify-between text-[10px] uppercase tracking-wide text-muted-foreground">
                      {citationLabel(c)}
                      <span className="font-mono normal-case">{c.start_char}–{c.end_char}</span>
                    </span>
                    <span className="line-clamp-3 font-serif leading-5">“{c.quote}”</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Relationships ({out.length + inc.length})</h3>
          {out.length + inc.length === 0 ? (
            <p className="text-xs text-muted-foreground">No relationships extracted for this entity.</p>
          ) : (
            <ul className="space-y-1.5">
              {out.map((r, i) => <RelRow key={`o${i}`} r={r} dir="out" />)}
              {inc.map((r, i) => <RelRow key={`i${i}`} r={r} dir="in" />)}
            </ul>
          )}
        </section>

        <Button asChild variant="outline" size="sm" className="w-full">
          <Link to={citationLink(runId, entity, cites[0]?.index ?? 0)}>Open in document</Link>
        </Button>
      </div>
    </aside>
  )
}
