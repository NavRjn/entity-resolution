"""Export a curated set of runs as static JSON for the read-only demo build (frontend, VITE_STATIC=1).

Reads from a running API (default http://localhost:8000), so the files are exactly what the app consumes,
and writes them under frontend/public/demo-data/ (git-ignored). Only the runs in SHOWCASE are exported;
outputs/ itself is never published. Free: no LLM calls.

    uv run python -m uvicorn api.main:app        # in another terminal
    uv run python scripts/export_demo.py
    cd frontend && VITE_STATIC=1 npm run build    # dist/ is the deployable site
"""
import argparse
import json
import re
import shutil
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "frontend" / "public" / "demo-data"
INS = ROOT / "eval_runs" / "20261106_202054_insurance_letters" / "runs"
INS_BATCH = "20261106_202054_insurance_letters"

# (run_id in outputs/, display title, eval-run dir to copy into outputs/ if the run is not there yet).
# Every source here is synthetic or openly licensed; keep it that way (no client text, no CC-NC data).
SHOWCASE = [
    ("20260615_094234", "Aurora Strategic Holdings: compliance memo (synthetic)", None),
    (f"{INS_BATCH}__insurance_letters-Letter_130", "Life insurance demand letter #130 (synthetic)", INS / "insurance_letters-Letter_130"),
    (f"{INS_BATCH}__insurance_letters-Letter_157", "Life insurance demand letter #157 (synthetic)", INS / "insurance_letters-Letter_157"),
    (f"{INS_BATCH}__insurance_letters-Letter_113", "Life insurance demand letter #113 (synthetic)", INS / "insurance_letters-Letter_113"),
    ("20261106_140514_re_docred_relpass__re_docred-0331", "Wikipedia article (Re-DocRED #0331)", None),
]

# Must never appear in the published JSON: a Windows path (JSON-escaped "C:\\"), the local home, API keys.
FORBIDDEN = re.compile(r"\b[A-Za-z]:\\\\|Home Directory|navra|sk-[A-Za-z0-9_-]{20,}|pk-lf-|sk-lf-")


def get(base: str, path: str) -> bytes:
    with urllib.request.urlopen(base + path, timeout=60) as r:
        return r.read()


def write(rel: str, payload) -> None:
    dest = OUT / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(payload, bytes):
        dest.write_bytes(payload)
        return
    text = json.dumps(payload, ensure_ascii=False)
    leaks = sorted(set(FORBIDDEN.findall(text)))
    if leaks:
        sys.exit(f"refusing to write {rel}: contains {leaks}")
    dest.write_text(text, encoding="utf-8")


def clean(run: dict, title: str) -> dict:
    """Public summary: display title instead of the local file path."""
    run = {k: v for k, v in run.items() if k != "source_file"}
    run["source_name"] = title
    return run


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--api", default="http://localhost:8000")
    args = ap.parse_args()

    for run_id, _, src in SHOWCASE:
        dest = ROOT / "outputs" / run_id
        if not dest.exists():
            if not src or not src.exists():
                sys.exit(f"missing run {run_id}")
            shutil.copytree(src, dest)
            print(f"copied {src.name} -> outputs/{run_id}")

    if OUT.exists():
        shutil.rmtree(OUT)

    listed = {r["run_id"]: r for r in json.loads(get(args.api, "/api/runs"))}
    runs = []
    for run_id, title, _ in SHOWCASE:
        if run_id not in listed:
            sys.exit(f"API does not list {run_id} (restart the API after copying runs?)")
        runs.append(clean(listed[run_id], title))
        write(f"api/runs/{run_id}.json", json.loads(get(args.api, f"/api/runs/{run_id}")))
        write(f"api/runs/{run_id}/summary.json", clean(json.loads(get(args.api, f"/api/runs/{run_id}/summary")), title))
        write(f"api/runs/{run_id}/document.json", json.loads(get(args.api, f"/api/runs/{run_id}/document")))
        write(f"api/runs/{run_id}/export.xlsx", get(args.api, f"/api/runs/{run_id}/export.xlsx"))
        print(f"exported {run_id}")
    write("api/runs.json", runs)

    overview = json.loads(get(args.api, "/api/overview"))
    overview["totals"] = {
        "runs": len(runs),
        "completed": sum(r["status"] == "completed" for r in runs),
        "failed": sum(r["status"] == "failed" for r in runs),
        "entities": sum(r["n_entities"] or 0 for r in runs),
        "relationships": sum(r["n_relationships"] or 0 for r in runs),
        "cost_usd": round(sum(r["cost_usd"] or 0 for r in runs), 4),
    }
    write("api/overview.json", overview)
    print(f"wrote {OUT.relative_to(ROOT)} ({len(runs)} runs)")


if __name__ == "__main__":
    main()
