import { useMemo } from "react"
import { useApi } from "@/lib/api"

/** One run: full payload plus header summary, with lookups the views share (entity by id, relationship degree). */
export function useRun(runId) {
  const full = useApi(runId ? `/api/runs/${runId}` : null)
  const sum = useApi(runId ? `/api/runs/${runId}/summary` : null)
  const data = full.data

  const entities = useMemo(() => data?.entities || [], [data])
  const relationships = useMemo(() => data?.relationships || [], [data])
  const byId = useMemo(() => new Map(entities.map((e) => [e.entity_id, e])), [entities])
  const degree = useMemo(() => {
    const d = new Map()
    for (const r of relationships) {
      d.set(r.source_entity_id, (d.get(r.source_entity_id) || 0) + 1)
      d.set(r.target_entity_id, (d.get(r.target_entity_id) || 0) + 1)
    }
    return d
  }, [relationships])

  return {
    loading: full.loading,
    error: full.error,
    status: data?.status,
    runError: data?.error,
    entities,
    relationships,
    byId,
    degree,
    summary: sum.data,
  }
}
