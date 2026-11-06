import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table"
import { ArrowDown, ArrowUp, Check, Columns3, Download, Search, X } from "lucide-react"
import { Popover } from "radix-ui"

import { cn } from "@/lib/utils"

const cellText = (col, row, value) => {
  const t = col.columnDef.meta?.text?.(row.original)
  if (t != null) return String(t)
  if (Array.isArray(value)) return value.join(", ")
  return value == null ? "" : String(value)
}

const tsvEscape = (s) => (/[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
const csvEscape = (s) => (/[,\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

/**
 * Spreadsheet-style grid on @tanstack/react-table: sticky header and row numbers, sortable and resizable
 * columns, per-column filters, a cell cursor (arrow keys, Shift to extend), Ctrl+C copy as TSV, CSV export.
 *
 * Column meta: { filter: "text" | "num" | "select", options?: string[], text?: row => string, align?: "right" }.
 */
export default function DataGrid({ data, columns, onRowClick, getRowId, activeId, filename = "export", height = "calc(100vh - 22rem)", toolbar, emptyText = "No rows" }) {
  const [sorting, setSorting] = useState([])
  const [columnFilters, setColumnFilters] = useState([])
  const [globalFilter, setGlobalFilter] = useState("")
  const [columnVisibility, setColumnVisibility] = useState({})
  const [sel, setSel] = useState(null) // { a: {r,c}, f: {r,c} }
  const [toast, setToast] = useState(null)
  const scrollRef = useRef(null)

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table is used as documented; nothing here is memoised on `table`
  const table = useReactTable({
    data,
    columns,
    getRowId,
    state: { sorting, columnFilters, globalFilter, columnVisibility },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    columnResizeMode: "onChange",
    defaultColumn: { size: 140, minSize: 60 },
    globalFilterFn: (row, _id, value) => {
      const q = String(value).toLowerCase()
      return row.getVisibleCells().some((c) => cellText(c.column, row, c.getValue()).toLowerCase().includes(q))
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  })

  const rows = table.getRowModel().rows
  const cols = table.getVisibleLeafColumns()
  const hasFilters = columnFilters.length > 0 || globalFilter

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 1800)
    return () => clearTimeout(t)
  }, [toast])

  const range = useMemo(() => {
    if (!sel) return null
    return {
      r0: Math.min(sel.a.r, sel.f.r), r1: Math.max(sel.a.r, sel.f.r),
      c0: Math.min(sel.a.c, sel.f.c), c1: Math.max(sel.a.c, sel.f.c),
    }
  }, [sel])

  // Keep the cursor inside the grid when rows or columns shrink (filtering, hiding columns).
  const clamp = useCallback((p) => ({ r: Math.max(0, Math.min(p.r, rows.length - 1)), c: Math.max(0, Math.min(p.c, cols.length - 1)) }), [rows.length, cols.length])

  const move = (e, dr, dc) => {
    e.preventDefault()
    if (!rows.length) return
    const base = sel?.f ?? { r: 0, c: 0 }
    const next = clamp({ r: base.r + dr, c: base.c + dc })
    setSel((s) => (e.shiftKey && s ? { a: s.a, f: next } : { a: next, f: next }))
    requestAnimationFrame(() => scrollRef.current?.querySelector(`[data-cell="${next.r}-${next.c}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }))
  }

  const copy = async () => {
    if (!range) return
    const lines = []
    for (let r = range.r0; r <= range.r1; r++) {
      const row = rows[r]
      if (!row) continue
      const cells = row.getVisibleCells()
      lines.push(cells.slice(range.c0, range.c1 + 1).map((c) => tsvEscape(cellText(c.column, row, c.getValue()))).join("\t"))
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"))
      setToast(`Copied ${(range.r1 - range.r0 + 1) * (range.c1 - range.c0 + 1)} cells`)
    } catch {
      setToast("Clipboard unavailable")
    }
  }

  const onKeyDown = (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    const mod = e.ctrlKey || e.metaKey
    if (e.key === "ArrowDown") move(e, 1, 0)
    else if (e.key === "ArrowUp") move(e, -1, 0)
    else if (e.key === "ArrowRight") move(e, 0, 1)
    else if (e.key === "ArrowLeft") move(e, 0, -1)
    else if (e.key === "PageDown") move(e, 10, 0)
    else if (e.key === "PageUp") move(e, -10, 0)
    else if (e.key === "Home") move(e, 0, -999)
    else if (e.key === "End") move(e, 0, 999)
    else if (mod && e.key.toLowerCase() === "c") { e.preventDefault(); copy() }
    else if (mod && e.key.toLowerCase() === "a") {
      e.preventDefault()
      if (rows.length) setSel({ a: { r: 0, c: 0 }, f: { r: rows.length - 1, c: cols.length - 1 } })
    } else if (e.key === "Enter" && sel && rows[sel.f.r]) onRowClick?.(rows[sel.f.r].original)
    else if (e.key === "Escape") setSel(null)
  }

  const exportCsv = () => {
    const head = cols.map((c) => csvEscape(typeof c.columnDef.header === "string" ? c.columnDef.header : c.id)).join(",")
    const body = rows.map((row) => row.getVisibleCells().map((c) => csvEscape(cellText(c.column, row, c.getValue()))).join(","))
    const url = URL.createObjectURL(new Blob(["﻿" + [head, ...body].join("\n")], { type: "text/csv;charset=utf-8" }))
    const a = Object.assign(document.createElement("a"), { href: url, download: `${filename}.csv` })
    a.click()
    URL.revokeObjectURL(url)
  }

  const nSel = range ? (range.r1 - range.r0 + 1) * (range.c1 - range.c0 + 1) : 0

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <div className="relative min-w-40 flex-1 sm:max-w-xs">
          <Search className="absolute left-2 top-1.5 size-3.5 text-muted-foreground" />
          <input
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Search all columns…"
            aria-label="Search all columns"
            className="h-7 w-full rounded-md border bg-background pl-7 pr-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </div>
        {hasFilters && (
          <button onClick={() => { setColumnFilters([]); setGlobalFilter("") }} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent">
            <X className="size-3" /> Clear filters
          </button>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {toolbar}
          <Popover.Root>
            <Popover.Trigger className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-background px-2 text-xs hover:bg-accent">
              <Columns3 className="size-3.5" /> Columns
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={6} className="z-50 w-48 rounded-lg border bg-popover p-1.5 text-sm shadow-lg">
                {table.getAllLeafColumns().map((c) => (
                  <button
                    key={c.id}
                    onClick={() => c.toggleVisibility()}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                  >
                    <span className="flex size-3.5 items-center justify-center rounded-sm border">{c.getIsVisible() && <Check className="size-3" />}</span>
                    {typeof c.columnDef.header === "string" ? c.columnDef.header : c.id}
                  </button>
                ))}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <button onClick={exportCsv} className="inline-flex h-7 items-center gap-1.5 rounded-md border bg-background px-2 text-xs hover:bg-accent">
            <Download className="size-3.5" /> CSV
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        role="grid"
        aria-rowcount={rows.length}
        aria-label="Data grid"
        className="scroll-thin overflow-auto outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
        style={{ maxHeight: height }}
      >
        <table className="border-separate border-spacing-0 text-[13px]" style={{ width: table.getTotalSize() + 44, minWidth: "100%", tableLayout: "fixed" }}>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <Fragment key={hg.id}>
                <tr>
                  <th className="sticky left-0 top-0 z-30 h-8 w-11 border-b border-r bg-muted text-[10px] font-normal text-muted-foreground">#</th>
                  {hg.headers.map((h) => {
                    const dir = h.column.getIsSorted()
                    return (
                      <th
                        key={h.id}
                        style={{ width: h.getSize() }}
                        aria-sort={dir ? (dir === "asc" ? "ascending" : "descending") : undefined}
                        className="sticky top-0 z-20 h-8 select-none border-b border-r bg-muted px-2 text-left text-xs font-medium"
                      >
                        <button onClick={h.column.getToggleSortingHandler()} className={cn("flex w-full items-center gap-1 truncate", h.column.columnDef.meta?.align === "right" && "justify-end")}>
                          <span className="truncate">{flexRender(h.column.columnDef.header, h.getContext())}</span>
                          {dir === "asc" && <ArrowUp className="size-3 shrink-0" />}
                          {dir === "desc" && <ArrowDown className="size-3 shrink-0" />}
                        </button>
                        <div
                          onMouseDown={h.getResizeHandler()}
                          onTouchStart={h.getResizeHandler()}
                          onClick={(e) => e.stopPropagation()}
                          className={cn("absolute right-0 top-0 h-full w-1.5 cursor-col-resize touch-none hover:bg-ring/50", h.column.getIsResizing() && "bg-ring")}
                        />
                      </th>
                    )
                  })}
                </tr>
                <tr>
                  <th className="sticky left-0 top-8 z-30 h-7 border-b border-r bg-muted" />
                  {hg.headers.map((h) => {
                    const meta = h.column.columnDef.meta || {}
                    return (
                      <th key={h.id} className="sticky top-8 z-20 h-7 border-b border-r bg-muted/80 px-1 font-normal">
                        {meta.filter === "select" ? (
                          <select
                            value={h.column.getFilterValue() ?? ""}
                            onChange={(e) => h.column.setFilterValue(e.target.value || undefined)}
                            aria-label={`Filter ${h.id}`}
                            className="h-5 w-full rounded border bg-background px-0.5 text-[11px]"
                          >
                            <option value="">All</option>
                            {(meta.options || []).map((o) => <option key={o}>{o}</option>)}
                          </select>
                        ) : meta.filter ? (
                          <input
                            value={h.column.getFilterValue() ?? ""}
                            onChange={(e) => h.column.setFilterValue(e.target.value || undefined)}
                            placeholder={meta.filter === "num" ? ">n  <n  =n" : "filter"}
                            aria-label={`Filter ${h.id}`}
                            className="h-5 w-full rounded border bg-background px-1.5 text-[11px] outline-none placeholder:text-muted-foreground/60 focus-visible:ring-1 focus-visible:ring-ring"
                          />
                        ) : null}
                      </th>
                    )
                  })}
                </tr>
              </Fragment>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={cols.length + 1} className="py-12 text-center text-sm text-muted-foreground">{emptyText}</td></tr>
            )}
            {rows.map((row, r) => {
              const active = activeId != null && row.id === activeId
              return (
                <tr key={row.id} aria-rowindex={r + 1} className={cn("group", active && "bg-accent/70")}>
                  <td className={cn("sticky left-0 z-10 border-b border-r bg-muted/60 text-center text-[10px] text-muted-foreground tnum", range && r >= range.r0 && r <= range.r1 && "bg-accent font-medium text-foreground")}>
                    {r + 1}
                  </td>
                  {row.getVisibleCells().map((cell, c) => {
                    const inRange = range && r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1
                    const isFocus = sel && sel.f.r === r && sel.f.c === c
                    return (
                      <td
                        key={cell.id}
                        data-cell={`${r}-${c}`}
                        role="gridcell"
                        onClick={(e) => {
                          setSel((s) => (e.shiftKey && s ? { a: s.a, f: { r, c } } : { a: { r, c }, f: { r, c } }))
                          if (!e.shiftKey) onRowClick?.(row.original)
                        }}
                        style={{ width: cell.column.getSize() }}
                        className={cn(
                          "h-8 scroll-mt-16 scroll-ml-12 cursor-default truncate border-b border-r px-2 group-hover:bg-accent/40",
                          cell.column.columnDef.meta?.align === "right" && "tnum text-right",
                          inRange && "bg-accent",
                          isFocus && "outline-2 -outline-offset-2 outline-ring"
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-4 border-t bg-muted/40 px-3 py-1 text-[11px] text-muted-foreground">
        <span className="tnum">{rows.length === data.length ? `${data.length} rows` : `${rows.length} of ${data.length} rows`}</span>
        {nSel > 1 && <span className="tnum">{nSel} cells selected</span>}
        <span className="ml-auto hidden sm:inline">Arrows move · Shift extends · Ctrl+C copies · Enter opens</span>
        {toast && <span className="font-medium text-foreground" role="status">{toast}</span>}
      </div>
    </div>
  )
}
