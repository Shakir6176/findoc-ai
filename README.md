# FinDoc AI

🔗 **Live demo:** https://findoc-shakir.duckdns.org/#app (upload a financial PDF and ask a question)

Ask questions about financial PDFs (annual reports, fund factsheets) and get answers with **page citations**, from a **LangGraph agent** that searches, calculates and checks its own answers.

**Stack:** Python · FastAPI · LangGraph · PostgreSQL + pgvector · Gemini API · Node.js · React · Docker · AWS EC2

## Features

- **PDF ingestion**: text read page by page, split into overlapping chunks, embedded and stored in pgvector
- **Hybrid search**: vector search + PostgreSQL full-text search, merged with Reciprocal Rank Fusion (RRF)
- **LangGraph agent** with two tools:
  - `search_documents`: hybrid search over uploaded documents
  - `calculate`: safe arithmetic (no `eval`), so numbers like growth and ratios are exact
- **Guardrails**:
  - Input guard: refuses personal investment advice ("Should I buy...?")
  - Grounding check: a second LLM call verifies the answer is supported by the retrieved text, otherwise returns "Not found in the documents."
- **Citations**: every answer lists document name and page numbers
- **Document management**: upload, replace (re-index a new version) and delete PDFs
- **Web app**: 3D landing page, chat with an animated assistant, and a Library page with live upload progress
- **Node.js gateway**: rate limits (protects the free LLM quota), PDF checks (type, 10 MB max), serves the React app
- Handles Gemini **thought signatures** in multi-turn tool calling

## Architecture

```
Browser (React)
     │
     ▼
Node.js gateway ── rate limits, PDF checks, serves UI
     │
     ▼
FastAPI AI service
     │
     ├─ question → input guard ──(advice)──► refusal
     │                │
     │                ▼
     │         agent (LLM) ◄──► tools: search_documents, calculate
     │                │
     │                ▼
     │         grounding check ──► answer + sources + tools used
     │
     ▼
PostgreSQL + pgvector (chunks, embeddings, full-text index)
```

## Quick start (local)

Requirements: Docker Desktop and a free Gemini API key from https://aistudio.google.com/apikey

```bash
cp .env.example .env        # add your key to LLM_API_KEY
docker compose up -d --build
```

Open **http://localhost:3000** (web app) or **http://localhost:8000/docs** (API docs).

## Deployment (AWS)

Runs on one **AWS EC2** instance (Ubuntu, t3.small) with Docker Compose:

- 3 containers: `db` (Postgres + pgvector), `ai-service` (FastAPI), `web` (Node gateway + React build)
- Port 80 open through a security group; database and AI service are not exposed to the internet
- Containers restart automatically; data is kept in a Docker volume
- The API key lives only in `.env` on the server, never in Git

Update the live app:

```bash
cd ~/findoc-ai && git pull && sudo docker compose up -d --build
```

## API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/ingest` | Upload a PDF |
| GET | `/documents` | List documents |
| PUT | `/documents/{id}` | Replace a document with a new PDF |
| DELETE | `/documents/{id}` | Delete a document and its chunks |
| POST | `/ask` | Hybrid search + cited answer |
| POST | `/agent/ask` | LangGraph agent with tools and guardrails |

The gateway exposes the same routes under `/api` (for example `POST /api/ask` with `{"question": "...", "mode": "agent"}`).

### Example

```json
POST /agent/ask
{"question": "How much did net profit grow from FY2024-25 to FY2025-26 in crore?"}

{
  "answer": "Net profit grew by Rs 197 crore, from Rs 629 crore to Rs 826 crore (Sample_Annual_Report_FY26.pdf, page 4).",
  "tools_used": ["search_documents", "calculate"],
  "sources": [{"document": "Sample_Annual_Report_FY26.pdf", "page": 4}]
}
```

## Project structure

```
ai-service/app/
  main.py        FastAPI routes
  agent.py       LangGraph agent, tools, guardrails
  retrieval.py   hybrid search (vector + keyword + RRF)
  ingest.py      PDF → chunks → embeddings; replace and delete
  llm.py         Gemini client (OpenAI-compatible)
  db.py          PostgreSQL + pgvector schema
  config.py      settings
gateway/src/
  server.js      Express gateway: rate limits, uploads, proxy, static UI
frontend/src/
  App.jsx        chat app (Ask + Library views)
  Landing.jsx    3D landing page (react-three-fiber)
  Library.jsx    upload queue, progress, document cards
eval/
  questions.jsonl  48 test questions (facts, calculations, not-found, refusals)
  run_eval.py      evaluation script
```

## Roadmap

- [x] Hybrid search RAG with page citations
- [x] LangGraph agent with tools, guardrails and grounding check
- [x] Node.js gateway + React UI
- [x] Upload, replace and delete documents
- [x] Deploy on AWS EC2 with Docker Compose
- [ ] Run the full 48-question evaluation and publish results
- [ ] HTTPS with a custom domain
- [ ] CI/CD with GitHub Actions

Personal project using only public or fictional sample documents.