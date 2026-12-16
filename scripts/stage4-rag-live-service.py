"""Run the existing RAG app on loopback with cached weights and an index copy."""
import os, sys, json, shutil, socket, hashlib, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "output" / "stage4" / "rag-live-20261009"
SOURCE = ROOT / "rag-service" / "chroma_db"
COPY = OUT / "knowledge-copy"
OUT.mkdir(parents=True, exist_ok=True)
import argparse
parser = argparse.ArgumentParser()
parser.add_argument("--reuse", action="store_true")
parser.add_argument("--runtime-log")
args = parser.parse_args()
reuse = args.reuse
if args.runtime_log:
    log_path = Path(args.runtime_log).resolve()
    assert log_path.parent == (ROOT / "output" / "stage4" / "windows-runtime").resolve()
    sys.stdout = open(log_path, "a", encoding="utf-8", buffering=1)
    sys.stderr = sys.stdout
prior = json.loads((OUT / "ready.json").read_text(encoding="utf-8")) if reuse else None
if reuse:
    assert COPY.is_dir() and prior["copiedIndex"] == str(COPY)
    assert prior["originalIndex"] == str(SOURCE)
else:
    assert not (OUT / "ready.json").exists(), "Existing readiness record must be inspected before restarting"
# Acquire the exact loopback port before changing readiness or copying data.
sock = socket.socket()
sock.bind(("127.0.0.1", 5000))

def manifest(directory):
    return {str(p.relative_to(directory)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in directory.rglob("*") if p.is_file()}

original_files = prior["originalFiles"] if reuse else manifest(SOURCE)
if not reuse:
    assert not COPY.exists(), "Do not overwrite an earlier knowledge copy"
    shutil.copytree(SOURCE, COPY)
    assert manifest(COPY) == original_files
os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1",
                  ANONYMIZED_TELEMETRY="False", OMP_NUM_THREADS="2", TOKENIZERS_PARALLELISM="false",
                  HYDE_LLM_BASE_URL="", HYDE_LLM_API_KEY="", HYDE_LLM_MODEL="")
sys.path.insert(0, str(ROOT / "rag-service"))
import torch
torch.set_num_threads(2)
import retriever, wiki_builder
retriever.CHROMA_PATH = str(COPY)
wiki_builder.CHROMA_PATH = str(COPY)
collection = retriever.get_collection()
retriever.get_model()
assert collection.count() > 0
import main, uvicorn
app = main.app
counts = {"health": 0, "retrieve": 0}

@app.middleware("http")
async def count_requests(request, call_next):
    if request.url.path == "/rag/health": counts["health"] += 1
    if request.url.path == "/rag/retrieve": counts["retrieve"] += 1
    return await call_next(request)

@app.get("/__local/status")
async def local_status():
    return {"pid": os.getpid(), "root": str(ROOT), "copiedIndex": str(COPY), "counts": counts, "entries": collection.count(), "cachedModel": True}

@app.post("/__local/stop")
async def local_stop():
    server.should_exit = True
    return {"stopping": True}

server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=5000, log_level="warning"))
record = {"base": "http://127.0.0.1:5000", "pid": os.getpid(), "python": sys.executable,
          "entries": collection.count(), "copiedIndex": str(COPY), "originalIndex": str(SOURCE),
          "cachedModel": True, "modelDownloaded": False, "remoteTextGenerationEnabled": False, "reusedIndex": reuse,
          "originalFiles": original_files}
if reuse:
    history = OUT / "readiness-history"
    history.mkdir(exist_ok=True)
    shutil.copy2(OUT / "ready.json", history / f"ready-{prior['pid']}-{time.time_ns()}.json")
(OUT / "ready.json").write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps({"ready": True, "base": record["base"], "entries": record["entries"], "pid": record["pid"]}), flush=True)
try:
    server.run(sockets=[sock])
finally:
    (OUT / "stopped.json").write_text(json.dumps({"pid": os.getpid(), "counts": counts,
        "originalIndexUnchanged": manifest(SOURCE) == original_files}), encoding="utf-8")
