"""FinDoc AI service: upload PDFs and ask questions with page citations."""
import time

from fastapi import FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel

from .db import get_conn, init_db
from .ingest import ingest_pdf
from .llm import chat
from .retrieval import hybrid_search
from .agent import run_agent

app = FastAPI(title="FinDoc AI", version="0.1.0")

SYSTEM_PROMPT = """You answer questions about financial documents.
Rules:
- Use ONLY the numbered sources given. Do not use outside knowledge.
- After each fact, cite its source like [1] or [2].
- If the sources do not contain the answer, reply exactly: "Not found in the documents."
- Do not give personal investment advice (whether to buy, sell or hold). Politely decline such requests.
- Keep answers short and clear."""


class AskRequest(BaseModel):
    question: str
    document_id: int | None = None


@app.on_event("startup")
def startup() -> None:
    init_db()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/ingest")
async def ingest(file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(400, "Please upload a PDF file.")
    data = await file.read()
    try:
        return ingest_pdf(file.filename, data)
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.get("/documents")
def list_documents():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT d.id, d.name, d.pages, COUNT(c.id) FROM documents d "
            "LEFT JOIN chunks c ON c.document_id = d.id GROUP BY d.id ORDER BY d.id"
        ).fetchall()
    return [{"id": r[0], "name": r[1], "pages": r[2], "chunks": r[3]} for r in rows]



@app.post("/agent/ask")
def agent_ask(req: AskRequest):
    """Week 2: LangGraph agent with search + calculator tools, guardrail and grounding check."""
    start = time.perf_counter()
    result = run_agent(req.question)
    result["latency_ms"] = round((time.perf_counter() - start) * 1000)
    return result


@app.post("/ask")
def ask(req: AskRequest):
    start = time.perf_counter()
    sources = hybrid_search(req.question, req.document_id)
    if not sources:
        return {"answer": "Not found in the documents.", "sources": [], "latency_ms": 0}

    context = "\n\n".join(
        f"[{i}] ({s['document']}, page {s['page']})\n{s['content']}" for i, s in enumerate(sources, 1)
    )
    answer, usage = chat(SYSTEM_PROMPT, f"Sources:\n{context}\n\nQuestion: {req.question}")
    return {
        "answer": answer,
        "sources": [
            {"n": i, "document": s["document"], "page": s["page"], "preview": s["content"][:200],
             "found_by": [m for m, ok in (("vector", s["in_vector"]), ("keyword", s["in_keyword"])) if ok]}
            for i, s in enumerate(sources, 1)
        ],
        "usage": usage,
        "latency_ms": round((time.perf_counter() - start) * 1000),
    }