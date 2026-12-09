# FinDoc AI

Ask questions about financial PDFs (annual reports, fund factsheets) and get answers with **page citations**, from a **LangGraph agent** that searches, calculates and checks its own answers.

**Stack:** Python · FastAPI · LangGraph · PostgreSQL + pgvector · Gemini API · Docker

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
- Handles Gemini **thought signatures** in multi-turn tool calling

## Architecture

```
question → input guard ──(advice)──► refusal
              │
              ▼
           agent (LLM) ◄──► tools: search_documents, calculate
              │
              ▼
        grounding check ──► answer + sources + tools used
```

## Quick start

Requirements: Docker Desktop and a free Gemini API key from https://aistudio.google.com/apikey

```bash
cp .env.example .env        # add your key to LLM_API_KEY
docker compose up -d --build
```

Open **http://localhost:8000/docs**

## API

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Health check |
| POST | `/ingest` | Upload a PDF |
| GET | `/documents` | List documents |
| POST | `/ask` | Hybrid search + cited answer |
| POST | `/agent/ask` | LangGraph agent with tools and guardrails |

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
  ingest.py      PDF → chunks → embeddings
  llm.py         Gemini client (OpenAI-compatible)
  db.py          PostgreSQL + pgvector schema
  config.py      settings
```

## Roadmap

- [x] Hybrid search RAG with page citations
- [x] LangGraph agent with tools, guardrails and grounding check
- [ ] Evaluation on a 50-question test set (retrieval hit rate, faithfulness)
- [ ] Node.js gateway + React UI
- [ ] Deploy on AWS (RDS, S3, EC2)

Personal project using only public or fictional sample documents.