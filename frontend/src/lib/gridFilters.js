/** `>5`, `<=2`, `=3` or a plain number/substring, for numeric columns. */
export function numFilter(row, columnId, value) {
  const v = row.getValue(columnId)
  const m = /^\s*(>=|<=|>|<|=)?\s*(-?\d+(?:\.\d+)?)\s*$/.exec(String(value))
  if (!m) return String(v ?? "").includes(String(value).trim())
  const n = Number(m[2])
  const x = Number(v)
  switch (m[1]) {
    case ">": return x > n
    case ">=": return x >= n
    case "<": return x < n
    case "<=": return x <= n
    default: return x === n
  }
}

export function selectFilter(row, columnId, value) {
  return !value || row.getValue(columnId) === value
}
