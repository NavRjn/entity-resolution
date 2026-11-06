import { useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { FileText, Loader2, UploadCloud, X } from "lucide-react"

import { Page } from "@/components/AppShell"
import { ErrorNote, PageHeader } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { API } from "@/lib/api"
import { cn } from "@/lib/utils"

const ACCEPT = [".txt", ".md", ".pdf", ".docx"]

export default function UploadNew() {
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState(null)
  const inputRef = useRef(null)
  const navigate = useNavigate()

  function pick(f) {
    if (!f) return
    const ok = ACCEPT.some((ext) => f.name.toLowerCase().endsWith(ext))
    setError(ok ? null : new Error(`Unsupported file type. Use ${ACCEPT.join(", ")}.`))
    setFile(ok ? f : null)
  }

  async function submit() {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const body = new FormData()
      body.append("file", file)
      const resp = await fetch(`${API}/api/uploads`, { method: "POST", body })
      if (!resp.ok) throw new Error(`Upload failed (${resp.status})`)
      const data = await resp.json()
      navigate("/runs/creating", { state: { uploadId: data.upload_id } })
    } catch (e) {
      setError(e)
      setBusy(false)
    }
  }

  return (
    <Page className="max-w-2xl">
      <PageHeader eyebrow="New analysis" title="Upload a document" description="Entities and relationships are extracted with a citation back to the exact passage." />

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]) }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed bg-card px-6 py-14 text-center transition",
          drag ? "border-primary bg-accent" : "hover:border-primary/50 hover:bg-accent/40"
        )}
      >
        <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <UploadCloud className="size-5" />
        </div>
        <div className="font-medium">Drop a file here, or click to browse</div>
        <div className="mt-1 text-sm text-muted-foreground">Supported: {ACCEPT.join("  ")}</div>
        <input ref={inputRef} type="file" hidden accept={ACCEPT.join(",")} onChange={(e) => pick(e.target.files?.[0])} />
      </div>

      {file && (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs">
          <FileText className="size-5 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{file.name}</div>
            <div className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</div>
          </div>
          <button onClick={() => setFile(null)} aria-label="Remove file" className="rounded-md p-1 text-muted-foreground hover:bg-accent">
            <X className="size-4" />
          </button>
        </div>
      )}

      {error && <ErrorNote error={error} />}

      <div className="flex justify-end">
        <Button size="lg" onClick={submit} disabled={!file || busy}>
          {busy && <Loader2 className="animate-spin" />}
          {busy ? "Uploading…" : "Upload & create run"}
        </Button>
      </div>
    </Page>
  )
}
