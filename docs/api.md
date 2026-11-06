### `GET /api/runs`
`status` is `completed`, `failed` or `pending`. Every summary field is `null` (or `{}` for `types`) when the run lacks `output.json` / `ops.json`.
```json
[{ "run_id": "20261031_134601", "source_file": "uploads\5a4fd93d_zero1.txt", "source_name": "5a4fd93d_zero1.txt",
   "created_at": "2026-10-31T13:46:15.310912", "status": "completed",
   "n_entities": 7, "n_relationships": 13, "types": { "company": 3, "person": 2, "agreement": 2 },
   "cost_usd": 0.25, "latency_s": 12.5, "backend": "docling", "dataset": null, "model": "gpt-4o", "git_sha": "abc1234" }]
```

### `GET /api/runs/{run_id}/summary`
The same summary fields for one run (plus `error`), without the entity payload; `404` for an unknown run. Used for the run header.

### `GET /api/overview`
Totals across saved runs and the evalkit history (`metrics/history.csv`, empty when absent), used by the home page.
```json
{ "totals": { "runs": 93, "completed": 80, "failed": 0, "entities": 1113, "relationships": 612, "cost_usd": 2.5467 },
  "history": [{ "timestamp": "...", "eval_id": "...", "dataset": "ler", "backend": "docling", "model": "gpt-4o", "git_sha": "9a25439",
                "n_docs": 5, "entity_f1_lenient": 0.23, "relation_f1_strict": null, "cost_usd": 0.45 }] }
```

# API reference

Base URL `http://localhost:8000`. CORS allows only `http://localhost:5173`. No authentication. Source: [`api/main.py`](../api/main.py).

## Uploads

### `POST /api/uploads`
Multipart form with a `file` field.

```json
{ "upload_id": "5a4fd93d", "filename": "test-synthetic.txt", "stored_filename": "5a4fd93d_test-synthetic.txt" }
```

### `GET /api/uploads`
```json
[{ "upload_id": "5a4fd93d", "filename": "test-synthetic.txt", "stored_filename": "5a4fd93d_test-synthetic.txt",
   "size_bytes": 2048, "uploaded_at": "2026-10-31T13:46:01.123456" }]
```

### `POST /api/uploads/{upload_id}/run`
Starts extraction in the background. `404` if the upload does not exist.

```json
{ "run_id": "20261031_134601", "status": "pending" }
```

### `GET /api/uploads/{upload_id}/document`
`.txt` returns `{upload_id, type: "text", content}`; `.pdf` returns a "not implemented" message; other types `400`.

## Runs

### `GET /api/runs`
```json
[{ "run_id": "20261031_134601", "source_file": "uploads\\5a4fd93d_zero1.txt", "created_at": "2026-10-31T13:46:15.310912" }]
```

### `GET /api/runs/{run_id}`
Pending (no `output.json` yet, **also returned for crashed runs and unknown ids**):
```json
{ "run_id": "20261031_134601", "status": "pending" }
```
Completed:
```json
{
  "run_id": "20261031_134601",
  "status": "completed",
  "entities": [{
    "entity_id": "Company_91aeb0cfd4ac6884",
    "canonical_name": "Northbridge Risk Holdings",
    "entity_type": "Company",
    "aliases": [],
    "citations": [{ "file_id": "2f1b…", "chunk_id": 0, "start_char": 0, "end_char": 0, "quote": "#/texts/0" }]
  }],
  "relationships": [{
    "source_entity_id": "Person_…", "target_entity_id": "Company_…", "relationship_type": "controls",
    "citation": { "file_id": "NA", "chunk_id": 0, "start_char": 0, "end_char": 0, "quote": "" }
  }]
}
```

### `GET /api/runs/{run_id}/manifest`
`{run_id, created_at, source_file, seed, chunk_max_chars, chunk_overlap_chars}`; `404` if missing.

### `GET /api/runs/{run_id}/graph`
```json
{ "nodes": [{ "id": "Company_…", "label": "Northbridge Risk Holdings", "entity_type": "Company" }],
  "edges": [{ "source": "Person_…", "target": "Company_…", "relationship": "controls", "evidence": "" }] }
```
`404` if the run has no `output.json`. Edges whose endpoints are not entities are skipped.

### `GET /api/runs/{run_id}/document`
`{run_id, document}` with the source text; `404` if the run or source file is missing.

## Not used by the UI (legacy-era, kept for compatibility)
`GET /api/runs/{run_id}/entities`, `POST /api/runs/{run_id}/relationships`, `GET /` (health), `GET /debug` (remove before exposing the API).
