/** Diff of two runs' extraction output. A is the baseline, B the run being judged against it. */

import { typeKey } from "./entities.js"

const norm = (s) => (s || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim()
const nameSet = (e) => new Set([e.canonical_name, ...(e.aliases || [])].map(norm).filter(Boolean))
const nCites = (e) => (e.citations || []).filter((c) => c.end_char > c.start_char).length

/**
 * Entities match when any name or alias coincides (normalised: case, accents, punctuation).
 * Ties prefer an exact canonical-name hit, then the same type. One-to-one.
 */
export function matchEntities(a, b) {
  const index = new Map()
  for (const e of b) for (const n of nameSet(e)) index.set(n, [...(index.get(n) || []), e])
  const used = new Set()
  const pairs = new Map() // A entity_id -> B entity
  for (const ea of a) {
    const score = new Map()
    for (const n of nameSet(ea)) {
      for (const eb of index.get(n) || []) {
        if (used.has(eb.entity_id)) continue
        const s = 1 + (n === norm(ea.canonical_name) ? 2 : 0) + (n === norm(eb.canonical_name) ? 2 : 0) + (typeKey(ea.entity_type) === typeKey(eb.entity_type) ? 1 : 0)
        score.set(eb, (score.get(eb) || 0) + s)
      }
    }
    let best = null
    for (const [eb, s] of score) if (!best || s > best.s) best = { eb, s }
    if (best) {
      pairs.set(ea.entity_id, best.eb)
      used.add(best.eb.entity_id)
    }
  }
  return pairs
}

export function compareRuns(A, B) {
  const pairs = matchEntities(A.entities, B.entities)
  const aOfB = new Map([...pairs].map(([aid, eb]) => [eb.entity_id, aid]))
  const aById = new Map(A.entities.map((e) => [e.entity_id, e]))

  const entities = []
  for (const ea of A.entities) {
    const eb = pairs.get(ea.entity_id)
    const tA = typeKey(ea.entity_type)
    if (!eb) {
      entities.push({ id: `a-${ea.entity_id}`, status: "removed", name: ea.canonical_name, typeA: tA, typeB: null, citesA: nCites(ea), citesB: null })
    } else {
      const tB = typeKey(eb.entity_type)
      entities.push({ id: `m-${ea.entity_id}`, status: tA === tB ? "unchanged" : "retyped", name: ea.canonical_name, nameB: eb.canonical_name, typeA: tA, typeB: tB, citesA: nCites(ea), citesB: nCites(eb) })
    }
  }
  for (const eb of B.entities) {
    if (!aOfB.has(eb.entity_id)) entities.push({ id: `b-${eb.entity_id}`, status: "added", name: eb.canonical_name, typeA: null, typeB: typeKey(eb.entity_type), citesA: null, citesB: nCites(eb) })
  }

  // Relationships are compared on the matched entity pair (direction matters), then on type.
  const key = (side, id) => (side === "A" ? id : aOfB.get(id) || `B:${id}`)
  const groups = new Map()
  const add = (side, r) => {
    const k = `${key(side, r.source_entity_id)}\u0000${key(side, r.target_entity_id)}`
    const g = groups.get(k) || { A: [], B: [] }
    g[side].push(r)
    groups.set(k, g)
  }
  A.relationships.forEach((r) => add("A", r))
  B.relationships.forEach((r) => add("B", r))

  const nameIn = (side, id) => (side === "A" ? aById.get(id)?.canonical_name : B.entities.find((e) => e.entity_id === id)?.canonical_name) || id
  const evidence = (r) => (r?.citation?.quote || "").replace(/\s+/g, " ").trim()
  const relationships = []
  let n = 0
  for (const g of groups.values()) {
    const bTypes = [...g.B]
    const onlyA = []
    for (const ra of g.A) {
      const i = bTypes.findIndex((rb) => rb.relationship_type === ra.relationship_type)
      const base = { id: `r${n++}`, source: nameIn("A", ra.source_entity_id), target: nameIn("A", ra.target_entity_id) }
      if (i >= 0) {
        const rb = bTypes.splice(i, 1)[0]
        relationships.push({ ...base, status: "unchanged", relA: ra.relationship_type, relB: rb.relationship_type, evidence: evidence(rb) })
      } else onlyA.push({ ra, base })
    }
    // an endpoint pair whose type differs between the runs is "retyped" rather than removed + added
    for (const { ra, base } of onlyA) {
      const rb = bTypes.shift()
      if (rb) relationships.push({ ...base, status: "retyped", relA: ra.relationship_type, relB: rb.relationship_type, evidence: evidence(rb) })
      else relationships.push({ ...base, status: "removed", relA: ra.relationship_type, relB: null, evidence: evidence(ra) })
    }
    for (const rb of bTypes) {
      relationships.push({ id: `r${n++}`, status: "added", source: nameIn("B", rb.source_entity_id), target: nameIn("B", rb.target_entity_id), relA: null, relB: rb.relationship_type, evidence: evidence(rb) })
    }
  }

  const tally = (rows) => rows.reduce((c, r) => ({ ...c, [r.status]: (c[r.status] || 0) + 1 }), { added: 0, removed: 0, retyped: 0, unchanged: 0 })
  return { entities, relationships, counts: { entities: tally(entities), relationships: tally(relationships) } }
}
