import { useEffect, useRef, useState } from "react";

const EXAMPLES = [
  { icon: "₹", text: "What was the net profit in FY2025-26?" },
  { icon: "∑", text: "How much did net profit grow from FY2024-25 to FY2025-26 in crore?" },
  { icon: "%", text: "What is the gross NPA?" },
  { icon: "⛨", text: "Should I buy this company's shares?" },
];

async function api(path, options) {
  const r = await fetch(`/api${path}`, options);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || data.detail || `Error ${r.status}`);
  return data;
}

function Typing() {
  return (
    <div className="msg bot typing" aria-label="Thinking">
      <span /><span /><span />
      <em>Searching documents and checking the answer…</em>
    </div>
  );
}

export default function App() {
  const [docs, setDocs] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState("agent");
  const [chat, setChat] = useState([]);
  const [asking, setAsking] = useState(false);
  const [toast, setToast] = useState(null);
  const fileRef = useRef(null);
  const listRef = useRef(null);

  const loadDocs = () => api("/documents").then(setDocs).catch(() => setDocs([]));
  useEffect(() => { loadDocs(); }, []);
  useEffect(() => {
    const el = listRef.current;
    if (el && chat.length) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [chat, asking]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  async function upload(file) {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api("/ingest", { method: "POST", body: form });
      await loadDocs();
      setToast({ ok: true, text: `${res.name} added · ${res.pages} pages` });
    } catch (err) {
      setToast({ ok: false, text: err.message });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function ask(text) {
    const q = (text ?? question).trim();
    if (!q || asking) return;
    setQuestion("");
    setChat((c) => [...c, { role: "user", text: q }]);
    setAsking(true);
    try {
      const res = await api("/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, mode }),
      });
      setChat((c) => [...c, { role: "bot", ...res }]);
    } catch (err) {
      setChat((c) => [...c, { role: "bot", answer: err.message, failed: true }]);
    } finally {
      setAsking(false);
    }
  }

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    upload(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="layout">
      <div className="glow glow-a" />
      <div className="glow glow-b" />

      <aside className="sidebar">
        <div className="brand">
          <div className="logo">F</div>
          <div>
            <h1>FinDoc <span>AI</span></h1>
            <p>Answers from your financial PDFs, with page citations</p>
          </div>
        </div>

        <label
          className={`dropzone ${dragging ? "drag" : ""} ${uploading ? "busy" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input ref={fileRef} type="file" accept="application/pdf" disabled={uploading}
                 onChange={(e) => upload(e.target.files?.[0])} />
          <div className="drop-icon">{uploading ? <span className="spinner" /> : "⇪"}</div>
          <strong>{uploading ? "Reading PDF…" : "Upload a PDF"}</strong>
          <small>{uploading ? "Chunking and embedding pages" : "Drag & drop or click · max 10 MB"}</small>
        </label>

        <h2>Documents <span className="count">{docs.length}</span></h2>
        {docs.length === 0 && <p className="muted">No documents yet. Upload one to start.</p>}
        <ul className="docs">
          {docs.map((d, i) => (
            <li key={d.id} style={{ animationDelay: `${i * 60}ms` }}>
              <div className="doc-icon">PDF</div>
              <div>
                <span className="doc-name">{d.name}</span>
                <span className="muted">{d.pages} pages · {d.chunks} chunks</span>
              </div>
            </li>
          ))}
        </ul>

        <h2>Mode</h2>
        <div className={`switch ${mode}`}>
          <span className="pill" />
          <button className={mode === "agent" ? "on" : ""} onClick={() => setMode("agent")}>Agent</button>
          <button className={mode === "basic" ? "on" : ""} onClick={() => setMode("basic")}>Basic RAG</button>
        </div>
        <p className="muted small">
          {mode === "agent"
            ? "LangGraph agent: search + calculator tools, advice guardrail and grounding check."
            : "Hybrid search (vector + keyword) and one LLM call with citations."}
        </p>

        <div className="stack">
          {["FastAPI", "LangGraph", "pgvector", "Node.js", "React", "Docker"].map((t) => <span key={t}>{t}</span>)}
        </div>
      </aside>

      <main className="chat">
        <div className="messages" ref={listRef}>
          {chat.length === 0 && (
            <div className="hero">
              <div className="hero-badge">RAG · Agents · Guardrails</div>
              <h2>Ask anything about your <span className="grad">financial documents</span></h2>
              <p>Every answer is grounded in your PDFs and shows the exact pages it came from.</p>
              <div className="examples">
                {EXAMPLES.map((ex, i) => (
                  <button key={ex.text} className="example" style={{ animationDelay: `${150 + i * 80}ms` }}
                          onClick={() => ask(ex.text)}>
                    <span className="ex-icon">{ex.icon}</span>
                    {ex.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {chat.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="msg user">{m.text}</div>
            ) : (
              <div key={i} className={`msg bot ${m.failed ? "failed" : ""}`}>
                <div className="avatar">AI</div>
                <div className="body">
                  <p>{m.answer}</p>
                  {m.tools_used?.length > 0 && (
                    <div className="tools">
                      {m.tools_used.map((t, j) => (
                        <span key={j} className="tag" style={{ animationDelay: `${j * 90}ms` }}>
                          {t === "calculate" ? "∑ calculate" : t === "search_documents" ? "⌕ search" : t}
                        </span>
                      ))}
                    </div>
                  )}
                  {m.sources?.length > 0 && (
                    <details>
                      <summary>
                        Sources
                        {[...new Set(m.sources.map((s) => s.page))].map((p) => (
                          <span key={p} className="page">p.{p}</span>
                        ))}
                      </summary>
                      {m.sources.map((s, j) => (
                        <div key={j} className="source">
                          <strong>{s.document} · page {s.page}</strong>
                          <span>{s.preview}…</span>
                        </div>
                      ))}
                    </details>
                  )}
                  {m.latency_ms != null && <span className="muted small">{(m.latency_ms / 1000).toFixed(1)} s</span>}
                </div>
              </div>
            )
          )}
          {asking && <Typing />}
        </div>

        <form className="ask" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your documents…"
            maxLength={500}
          />
          <button disabled={asking || !question.trim()} aria-label="Ask">
            <span>Ask</span> ➜
          </button>
        </form>
      </main>

      {toast && <div className={`toast ${toast.ok ? "ok" : "bad"}`}>{toast.text}</div>}
    </div>
  );
}