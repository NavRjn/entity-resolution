import { Link, useNavigate } from "react-router-dom"
import { FileText, Play, Plus, Upload } from "lucide-react"

import { Page } from "@/components/AppShell"
import { EmptyState, ErrorNote, PageHeader, PageSkeleton } from "@/components/kit"
import { Button } from "@/components/ui/button"
import { useApi } from "@/lib/api"
import { fmtDate } from "@/lib/entities"

const fmtSize = (b) => (b == null ? "–" : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`)

export default function Uploads() {
  const { data, error, loading } = useApi("/api/uploads")
  const navigate = useNavigate()
  const uploads = Array.isArray(data) ? data : data?.uploads || []

  if (loading) return <Page><PageSkeleton /></Page>
  if (error) return <Page><ErrorNote error={error} /></Page>

  return (
    <Page>
      <PageHeader
        eyebrow="Library"
        title="Uploads"
        description="Source documents. Create a run to extract entities and relationships from one."
        actions={<Button asChild><Link to="/uploads/new"><Plus /> Upload file</Link></Button>}
      />

      {uploads.length === 0 ? (
        <EmptyState icon={Upload} title="Nothing uploaded yet" action={<Button asChild><Link to="/uploads/new"><Plus /> Upload file</Link></Button>}>
          Uploaded files are stored locally and can be analysed as many times as you like.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">File</th>
                <th className="px-3 py-2 text-right font-medium">Size</th>
                <th className="px-3 py-2 font-medium">Uploaded</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => (
                <tr key={u.upload_id} className="border-b last:border-0 hover:bg-accent/40">
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2.5">
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{u.filename}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{u.upload_id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="tnum px-3 py-2 text-right text-muted-foreground">{fmtSize(u.size_bytes)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{fmtDate(new Date(u.uploaded_at))}</td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="outline" onClick={() => navigate("/runs/creating", { state: { uploadId: u.upload_id } })}>
                      <Play /> Create run
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  )
}
