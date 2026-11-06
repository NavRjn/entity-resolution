"""FastAPI endpoints, in-process. (The /document endpoints are under development and not covered.)"""


def test_healthcheck(client):
    r = client.get("/")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_cors_allows_frontend_origin(client):
    r = client.options(
        "/api/runs",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"},
    )
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_rejects_other_origin(client):
    r = client.options(
        "/api/runs",
        headers={"Origin": "http://127.0.0.1:5173", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in r.headers


# ---------- uploads ----------
def test_list_uploads_empty(client):
    assert client.get("/api/uploads").json() == []


def test_upload_stores_file_and_lists_it(client, workspace):
    r = client.post("/api/uploads", files={"file": ("hello.txt", b"hi there", "text/plain")})
    assert r.status_code == 200
    body = r.json()
    assert body["filename"] == "hello.txt"
    assert (workspace / "uploads" / body["stored_filename"]).read_bytes() == b"hi there"

    listed = client.get("/api/uploads").json()
    assert len(listed) == 1
    assert listed[0]["upload_id"] == body["upload_id"]
    assert listed[0]["filename"] == "hello.txt"
    assert listed[0]["size_bytes"] == 8


def test_upload_without_file_is_422(client):
    assert client.post("/api/uploads").status_code == 422


def test_filename_with_underscores_roundtrips(client):
    client.post("/api/uploads", files={"file": ("my_big_file.txt", b"x", "text/plain")})
    assert client.get("/api/uploads").json()[0]["filename"] == "my_big_file.txt"


# ---------- runs ----------
def test_run_unknown_upload_404(client):
    assert client.post("/api/uploads/nope1234/run").status_code == 404


def test_list_runs_empty(client):
    assert client.get("/api/runs").json() == []


def test_list_runs_reports_manifest_fields(client, legacy_run):
    runs = client.get("/api/runs").json()
    assert runs[0]["run_id"] == legacy_run
    assert runs[0]["created_at"] == "2026-01-01T00:00:00"
    assert runs[0]["source_file"].endswith("abcd1234_doc.txt")


def test_list_runs_tolerates_dir_without_manifest(client, workspace):
    (workspace / "outputs" / "half_done").mkdir()
    runs = client.get("/api/runs").json()
    assert len(runs) == 1
    assert {k: runs[0][k] for k in ("run_id", "source_file", "created_at", "status")} == {
        "run_id": "half_done", "source_file": None, "created_at": None, "status": "pending"}
    assert runs[0]["n_entities"] is None and runs[0]["cost_usd"] is None and runs[0]["types"] == {}


def test_get_run_pending_before_output(client, workspace):
    (workspace / "outputs" / "r9").mkdir()
    assert client.get("/api/runs/r9").json() == {"run_id": "r9", "status": "pending"}


def test_get_run_completed(client, legacy_run):
    body = client.get(f"/api/runs/{legacy_run}").json()
    assert body["status"] == "completed"
    assert len(body["entities"]) == 2 and len(body["relationships"]) == 1


def test_manifest_and_entities(client, legacy_run):
    assert client.get(f"/api/runs/{legacy_run}/manifest").json()["seed"] == 1
    assert len(client.get(f"/api/runs/{legacy_run}/entities").json()["canonical_entities"]) == 2


def test_manifest_entities_graph_404(client):
    for suffix in ("manifest", "entities", "graph"):
        assert client.get(f"/api/runs/missing/{suffix}").status_code == 404, suffix


def test_graph_nodes_and_edges(client, legacy_run):
    g = client.get(f"/api/runs/{legacy_run}/graph").json()
    assert {n["id"] for n in g["nodes"]} == {"E0", "E1"}
    assert g["nodes"][0]["entity_type"] in {"company", "agreement"}
    assert g["edges"] == [{"source": "E0", "target": "E1", "relationship": "participates_in", "evidence": "Acme"}]


def test_rerun_relationships_legacy_run(client, legacy_run, fake_llm):
    r = client.post(f"/api/runs/{legacy_run}/relationships")
    assert r.status_code == 200 and r.json()["relationships"] == 1


def test_rerun_relationships_unknown_run_is_500_with_detail(client, fake_llm):
    r = client.post("/api/runs/missing/relationships")
    assert r.status_code == 500 and r.json()["detail"]


def test_list_runs_reports_failed_status_from_ops(client, workspace):
    d = workspace / "outputs" / "crashed"
    d.mkdir()
    (d / "ops.json").write_text('{"status": "failed", "error": "boom"}', encoding="utf-8")
    assert client.get("/api/runs").json()[0]["status"] == "failed"


def test_run_document_prefers_document_txt_so_offsets_line_up(client, workspace):
    d = workspace / "outputs" / "r1"
    d.mkdir()
    (d / "document.txt").write_text("the text offsets index into", encoding="utf-8")
    (d / "manifest.json").write_text('{"run_id": "r1", "source_file": "gone.pdf", "document_file": "document.txt"}', encoding="utf-8")
    body = client.get("/api/runs/r1/document").json()
    assert body["document"] == "the text offsets index into" and body["offsets_valid"] is True


def test_run_document_pdf_without_document_txt_is_415_not_500(client, workspace):
    d = workspace / "outputs" / "r2"
    d.mkdir()
    pdf = workspace / "x.pdf"
    pdf.write_bytes(b"%PDF-1.4 \xff\xfe")
    (d / "manifest.json").write_text('{"run_id": "r2", "source_file": "%s"}' % str(pdf).replace("\\", "/"), encoding="utf-8")
    assert client.get("/api/runs/r2/document").status_code == 415


# ---------- run summaries and overview ----------
def test_list_runs_reports_summary_fields(client, legacy_run, workspace):
    (workspace / "outputs" / legacy_run / "ops.json").write_text(
        '{"backend": "docling", "latency_s": 12.5, "llm": {"cost_usd": 0.25, "by_model": {"gpt-4o": {}}},'
        ' "meta": {"dataset": "ler"}, "git": {"sha": "abc1234"}}', encoding="utf-8")
    run = client.get("/api/runs").json()[0]
    assert run["source_name"] == "abcd1234_doc.txt"
    assert (run["n_entities"], run["n_relationships"]) == (2, 1)
    assert run["types"] == {"company": 1, "agreement": 1}
    assert (run["cost_usd"], run["latency_s"], run["backend"]) == (0.25, 12.5, "docling")
    assert (run["dataset"], run["model"], run["git_sha"]) == ("ler", "gpt-4o", "abc1234")


def test_list_runs_summary_without_ops_is_null(client, legacy_run):
    run = client.get("/api/runs").json()[0]
    assert run["n_entities"] == 2
    assert run["cost_usd"] is None and run["latency_s"] is None and run["dataset"] is None


def test_overview_empty(client):
    body = client.get("/api/overview").json()
    assert body["history"] == []
    assert body["totals"] == {"runs": 0, "completed": 0, "failed": 0, "entities": 0, "relationships": 0, "cost_usd": 0.0}


def test_overview_totals_and_history(client, legacy_run, workspace):
    (workspace / "outputs" / legacy_run / "ops.json").write_text('{"llm": {"cost_usd": 0.5}}', encoding="utf-8")
    (workspace / "metrics").mkdir()
    (workspace / "metrics" / "history.csv").write_text(
        "timestamp,eval_id,dataset,backend,model,git_sha,n_docs,entity_f1_lenient,relation_f1_strict,cost_usd\n"
        "2026-01-01T00:00:00,e1,ler,docling,gpt-4o,abc,5,0.5,,0.45\n", encoding="utf-8")
    body = client.get("/api/overview").json()
    assert body["totals"] == {"runs": 1, "completed": 1, "failed": 0, "entities": 2, "relationships": 1, "cost_usd": 0.5}
    assert body["history"][0]["entity_f1_lenient"] == 0.5
    assert body["history"][0]["relation_f1_strict"] is None
    assert body["history"][0]["dataset"] == "ler"


def test_run_summary_endpoint(client, legacy_run):
    body = client.get(f"/api/runs/{legacy_run}/summary").json()
    assert body["run_id"] == legacy_run and body["status"] == "completed"
    assert body["source_name"] == "abcd1234_doc.txt" and body["n_entities"] == 2


def test_run_summary_unknown_run_is_404(client):
    assert client.get("/api/runs/missing/summary").status_code == 404
