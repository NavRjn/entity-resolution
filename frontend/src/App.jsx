import { Routes, Route } from "react-router-dom"

import AppShell from "./components/AppShell.jsx"
import Home from "./pages/Home.jsx"
import Runs from "./pages/Runs.jsx"
import RunDetail from "./pages/RunDetail.jsx"
import RunCreating from "./pages/RunCreating.jsx"
import GraphView from "./pages/GraphView.jsx"
import Uploads from "./pages/Uploads.jsx"
import UploadNew from "./pages/UploadNew.jsx"
import Relationships from "./pages/Relationships.jsx"
import Document from "./pages/Document.jsx"

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/runs" element={<Runs />} />
        <Route path="/runs/:runId" element={<RunDetail />} />
        <Route path="/runs/creating" element={<RunCreating />} />

        <Route path="/uploads" element={<Uploads />} />
        <Route path="/uploads/new" element={<UploadNew />} />
        <Route path="/runs/:runId/relationships" element={<Relationships />} />
        <Route path="/runs/:runId/document" element={<Document />} />
        <Route path="/runs/:runId/graph" element={<GraphView />} />
      </Routes>
    </AppShell>
  )
}
