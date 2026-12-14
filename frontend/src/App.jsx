import { useEffect, useRef, useState } from "react";
import Assistant from "./Assistant.jsx";
import Library from "./Library.jsx";
import "./Library.css";
import { CountUp, Particles, Sparkles, Spotlight, TypeText, tiltProps } from "./Effects.jsx";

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

function MiniOrb({ thinking }) {
  return (
    <div className={`mini-orb ${thinking ? "thinking" : ""}`} aria-hidden="true">
      <span className="mini-core" />
    </div>
  );
}

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
  </svg>
);
const ReplaceIcon = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />
  </svg>
);

function Typing() {
  return (
    <div className="msg bot">
      <MiniOrb thinking />
      <div className="typing">
        <span /><span /><span />
        <em>Searching documents and checking the answer…</em>
      </div>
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
  const [burst, setBurst] = useState(false);
  const [answered, setAnswered] = useState(0);
  const [confirmId, setConfirmId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [view, setView] = useState("ask");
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

  const totalPages = docs.reduce((s, d) => s + (d.pages || 0), 0);
  const totalChunks = docs.reduce((s, d) => s + (d.chunks || 0), 0);

  async function upload(file) {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api("/ingest", { method: "POST", body: form });
      await loadDocs();
      setToast({ ok: true, text: `${res.name} added · ${res.pages} pages` });
      setBurst(true);
      setTimeout(() => setBurst(false), 1200);
    } catch (err) {
      setToast({ ok: false, text: err.message });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removeDoc(doc) {
    setConfirmId(null);
    setBusyId(doc.id);
    try {
      await api(`/documents/${doc.id}`, { method: "DELETE" });
      await loadDocs();
      setToast({ ok: true, text: `${doc.name} deleted` });
    } catch (err) {
      setToast({ ok: false, text: err.message });
    } finally {
      setBusyId(null);
    }
  }

  async function replaceDoc(doc, file) {
    if (!file) return;
    setBusyId(doc.id);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api(`/documents/${doc.id}`, { method: "PUT", body: form });
      await loadDocs();
      setToast({ ok: true, text: `${doc.name} updated → ${res.name} · ${res.pages} pages` });
    } catch (err) {
      setToast({ ok: false, text: err.message });
    } finally {
      setBusyId(null);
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
      setChat((c) => [...c, { role: "bot", fresh: true, ...res }]);
      setAnswered((n) => n + 1);
    } catch (err) {
      setChat((c) => [...c, { role: "bot", answer: err.message, failed: true }]);
    } finally {
      setAsking(false);
    }
  }

  const settle = (i) => setChat((c) => c.map((m, j) => (j === i ? { ...m, fresh: false } : m)));

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    upload(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="layout">
      <div className="glow glow-a" />
      <div className="glow glow-b" />
      <Particles />
      <Spotlight />

      <aside className="sidebar">
        <a className="brand" href="#" title="Back to home">
          <div className="logo">F</div>
          <div>
            <h1>FinDoc <span>AI</span></h1>
            <p>Answers from your financial PDFs, with page citations</p>
          </div>
        </a>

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
          {uploading && <span className="progress" />}
          {burst && <Sparkles />}
        </label>

        <div className="stats">
          <div><strong><CountUp value={docs.length} /></strong><span>docs</span></div>
          <div><strong><CountUp value={totalPages} /></strong><span>pages</span></div>
          <div><strong><CountUp value={totalChunks} /></strong><span>chunks</span></div>
          <div><strong><CountUp value={answered} /></strong><span>answers</span></div>
        </div>

        <h2>Documents <span className="count">{docs.length}</span></h2>
        {docs.length === 0 && <p className="muted">No documents yet. Upload one to start.</p>}
        <ul className="docs">
          {docs.map((d, i) => (
            <li key={d.id} style={{ animationDelay: `${i * 60}ms` }} className={busyId === d.id ? "busy" : ""}>
              <div className="doc-icon">PDF</div>
              <div>
                <span className="doc-name" title={d.name}>{d.name}</span>
                <span className="muted">
                  {busyId === d.id ? "Updating…" : `${d.pages} pages · ${d.chunks} chunks`}
                </span>
              </div>
              {busyId === d.id ? (
                <span className="spinner" />
              ) : confirmId === d.id ? (
                <div className="confirm">
                  <span>Delete?</span>
                  <button className="yes" onClick={() => removeDoc(d)}>Yes</button>
                  <button onClick={() => setConfirmId(null)}>No</button>
                </div>
              ) : (
                <>
                  <span className="ready" title="Indexed" />
                  <div className="doc-actions">
                    <label className="icon-btn" title="Replace with a new version of this PDF">
                      <ReplaceIcon />
                      <input type="file" accept="application/pdf" hidden
                             onChange={(e) => { replaceDoc(d, e.target.files?.[0]); e.target.value = ""; }} />
                    </label>
                    <button className="icon-btn danger" title="Delete this document" onClick={() => setConfirmId(d.id)}>
                      <TrashIcon />
                    </button>
                  </div>
                </>
              )}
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

        <div className="pipeline">
          {["Question", "Guardrail", "Search", "Calculate", "Check", "Answer"].map((s, i) => (
            <span key={s} style={{ animationDelay: `${i * 0.35}s` }}>{s}</span>
          ))}
        </div>

        <div className="stack">
          {["FastAPI", "LangGraph", "pgvector", "Node.js", "React", "Docker"].map((t) => <span key={t}>{t}</span>)}
        </div>
      </aside>

      <main className="chat">
        <div className="view-tabs">
          <button className={view === "ask" ? "on" : ""} onClick={() => setView("ask")}>💬 Ask</button>
          <button className={view === "library" ? "on" : ""} onClick={() => setView("library")}>☁ Library</button>
        </div>

        {view === "library" ? (
          <Library
            docs={docs}
            reload={loadDocs}
            notify={setToast}
            busyId={busyId}
            onDelete={removeDoc}
            onReplace={replaceDoc}
            onAsk={(d) => { setView("ask"); setQuestion(`What are the key numbers in ${d.name}?`); }}
          />
        ) : (
        <>
        <div className="messages" ref={listRef}>
          {chat.length === 0 && (
            <div className="hero">
              <Assistant hasDocs={docs.length > 0} />
              <div className="hero-badge">RAG · Agents · Guardrails</div>
              <h2>Ask anything about your <span className="grad">financial documents</span></h2>
              <p>Every answer is grounded in your PDFs and shows the exact pages it came from.</p>
              <div className="examples">
                {EXAMPLES.map((ex, i) => (
                  <button key={ex.text} className="example" style={{ animationDelay: `${150 + i * 80}ms` }}
                          onClick={() => ask(ex.text)} {...tiltProps(8)}>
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
                <MiniOrb />
                <div className="body">
                  <p>{m.fresh ? <TypeText text={m.answer} onDone={() => settle(i)} /> : m.answer}</p>
                  {!m.fresh && m.tools_used?.length > 0 && (
                    <div className="tools">
                      {m.tools_used.map((t, j) => (
                        <span key={j} className="tag" style={{ animationDelay: `${j * 90}ms` }}>
                          {t === "calculate" ? "∑ calculate" : t === "search_documents" ? "⌕ search" : t}
                        </span>
                      ))}
                    </div>
                  )}
                  {!m.fresh && m.sources?.length > 0 && (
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
                  {!m.fresh && m.latency_ms != null && (
                    <span className="muted small">{(m.latency_ms / 1000).toFixed(1)} s</span>
                  )}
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
        </>
        )}
      </main>

      {toast && <div className={`toast ${toast.ok ? "ok" : "bad"}`}>{toast.text}</div>}
    </div>
  );
}