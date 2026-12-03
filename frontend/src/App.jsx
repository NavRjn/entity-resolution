import { Suspense, lazy } from "react"
import { Routes, Route } from "react-router-dom"

import AppShell from "./components/AppShell.jsx"
import { Page } from "./components/AppShell.jsx"
import { PageSkeleton } from "./components/kit.jsx"
import Home from "./pages/Home.jsx"
import { STATIC } from "./lib/api.js"

// Heavy views (graph canvas, markdown, data grid) load on demand so the first paint stays small.
const Runs = lazy(() => import("./pages/Runs.jsx"))
const RunDetail = lazy(() => import("./pages/RunDetail.jsx"))
const RunCreating = lazy(() => import("./pages/RunCreating.jsx"))
const GraphView = lazy(() => import("./pages/GraphView.jsx"))
const Uploads = lazy(() => import("./pages/Uploads.jsx"))
const UploadNew = lazy(() => import("./pages/UploadNew.jsx"))
const Relationships = lazy(() => import("./pages/Relationships.jsx"))
const Document = lazy(() => import("./pages/Document.jsx"))
const Compare = lazy(() => import("./pages/Compare.jsx"))
const Replay = lazy(() => import("./pages/Replay.jsx"))

export default function App() {
  return (
    <AppShell>
      <Suspense fallback={<Page><PageSkeleton /></Page>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/runs" element={<Runs />} />
          <Route path="/runs/compare" element={<Compare />} />
          <Route path="/runs/:runId" element={<RunDetail />} />
          {!STATIC && (
            <>
              <Route path="/runs/creating" element={<RunCreating />} />
              <Route path="/uploads" element={<Uploads />} />
              <Route path="/uploads/new" element={<UploadNew />} />
            </>
          )}
          <Route path="/runs/:runId/replay" element={<Replay />} />
          <Route path="/runs/:runId/relationships" element={<Relationships />} />
          <Route path="/runs/:runId/document" element={<Document />} />
          <Route path="/runs/:runId/graph" element={<GraphView />} />
        </Routes>
      </Suspense>
    </AppShell>
  )
}
