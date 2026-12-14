import { useRef, useState } from "react";

const MAX_MB = 10;
const fmtSize = (b) => (!b ? "0 KB" : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const HUES = [172, 222, 262, 320, 30, 198];

// upload one file with real progress (fetch() cannot report upload progress)
function sendFile(url, method, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      xhr.status < 400 ? resolve(data) : reject(new Error(data.error || data.detail || `Error ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

function Cloud({ active }) {
  const ref = useRef(null);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    ref.current?.style.setProperty("--rx", `${-y * 18}deg`);
    ref.current?.style.setProperty("--ry", `${x * 22}deg`);
  };
  const reset = () => { ref.current?.style.setProperty("--rx", "0deg"); ref.current?.style.setProperty("--ry", "0deg"); };
  const CLOUD = "M62 150 H196 C228 150 246 128 240 104 C235 83 216 71 196 73 C192 40 165 18 132 20 C103 22 82 41 76 66 C46 64 22 86 24 112 C26 134 42 150 62 150 Z";
  return (
    <div className={`cloud-stage ${active ? "active" : ""}`} onMouseMove={move} onMouseLeave={reset}>
      <div className="cloud-tilt" ref={ref}>
        <div className="cloud-float">
          {/* PDF pages flying into the cloud while uploading */}
          <div className="fly f1"><i /><i /><i /><b>PDF</b></div>
          <div className="fly f2"><i /><i /><i /><b>PDF</b></div>
          <div className="fly f3"><i /><i /><i /><b>PDF</b></div>
          <svg className="cloud" viewBox="0 0 260 170" aria-hidden="true">
            <defs>
              <linearGradient id="cBody" x1="0" y1="0" x2="0.3" y2="1">
                <stop offset="0" stopColor="#c7f9ff" />
                <stop offset="0.35" stopColor="#5eead4" />
                <stop offset="0.7" stopColor="#3b82f6" />
                <stop offset="1" stopColor="#4338ca" />
              </linearGradient>
              <radialGradient id="cGloss" cx="0.35" cy="0.2" r="0.6">
                <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="cRim" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
                <stop offset="0.5" stopColor="#fff" stopOpacity="0.1" />
                <stop offset="1" stopColor="#a5b4fc" stopOpacity="0.6" />
              </linearGradient>
              <filter id="cSoft"><feGaussianBlur stdDeviation="6" /></filter>
              <clipPath id="cClip"><path d={CLOUD} /></clipPath>
            </defs>
            <path d={CLOUD} fill="url(#cBody)" />
            <g clipPath="url(#cClip)">
              <ellipse cx="110" cy="50" rx="95" ry="44" fill="url(#cGloss)" />
              <ellipse cx="150" cy="172" rx="130" ry="36" fill="#1e1b4b" opacity="0.45" filter="url(#cSoft)" />
              <ellipse cx="200" cy="96" rx="22" ry="12" fill="#fff" opacity="0.35" filter="url(#cSoft)" />
            </g>
            <path d={CLOUD} fill="none" stroke="url(#cRim)" strokeWidth="2.5" />
            <g className="cloud-arrow">
              <path d="M130 136 V78 M104 100 L130 74 L156 100" fill="none" stroke="#0f172a" strokeOpacity="0.25" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 5)" />
              <path d="M130 136 V78 M104 100 L130 74 L156 100" fill="none" stroke="#fff" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </svg>
          <div className="cloud-badge">PDF</div>
        </div>
        <div className="cloud-shadow" />
      </div>
    </div>
  );
}

function Ring({ value, spin }) {
  const c = 2 * Math.PI * 13;
  return (
    <svg className={`ring ${spin ? "spin" : ""}`} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" />
      <circle cx="16" cy="16" r="13" className="fill" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
}

function Thumb({ doc }) {
  const h = HUES[doc.id % HUES.length];
  return (
    <div className="thumb" style={{ "--h": h }}>
      <div className="thumb-page">
        <span className="t-head" />
        <span className="t-line" /><span className="t-line short" /><span className="t-line" />
        <div className="t-bars">{[40, 65, 52, 85, 70].map((v, i) => <i key={i} style={{ height: `${v}%` }} />)}</div>
        <span className="t-line" /><span className="t-line short" />
      </div>
      <div className="thumb-page back" />
    </div>
  );
}

export default function Library({ docs, reload, notify, onAsk, onReplace, onDelete, busyId }) {
  const [queue, setQueue] = useState([]);
  const [drag, setDrag] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const inputRef = useRef(null);
  const running = useRef(false);
  const pending = useRef([]);

  const update = (id, patch) => setQueue((q) => q.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  async function addFiles(fileList) {
    const items = [...fileList].map((file, i) => {
      const id = `${Date.now()}-${i}-${file.name}`;
      let error = null;
      if (!file.name.toLowerCase().endsWith(".pdf")) error = "Only PDF files";
      else if (file.size > MAX_MB * 1024 * 1024) error = `Over ${MAX_MB} MB`;
      return { id, file, name: file.name, size: file.size, progress: 0, status: error ? "failed" : "waiting", error, rejected: !!error };
    });
    if (!items.length) return;
    setQueue((q) => [...q.filter((it) => it.status !== "done" && it.status !== "failed"), ...items]);
    if (inputRef.current) inputRef.current.value = "";
    if (running.current) {
      pending.current.push(...items.filter((it) => !it.error));
      return;
    }
    pending.current = items.filter((it) => !it.error);
    running.current = true;
    while (pending.current.length) {
      const it = pending.current.shift();
      update(it.id, { status: "uploading" });
      try {
        const res = await sendFile("/api/ingest", "POST", it.file, (p) =>
          update(it.id, { progress: p * 0.6, status: p >= 1 ? "indexing" : "uploading" }));
        update(it.id, { progress: 1, status: "done", pages: res.pages, chunks: res.chunks });
        await reload();
      } catch (err) {
        update(it.id, { status: "failed", error: err.message });
        notify({ ok: false, text: `${it.name}: ${err.message}` });
      }
    }
    running.current = false;
  }

  const active = queue.filter((it) => it.status === "uploading" || it.status === "indexing");
  const jobs = queue.filter((it) => !it.rejected);
  const doneCount = jobs.filter((it) => it.status === "done").length;
  const finished = jobs.filter((it) => it.status === "done" || it.status === "failed").length;
  const overall = jobs.length ? jobs.reduce((s, it) => s + (it.status === "done" || it.status === "failed" ? 1 : it.progress), 0) / jobs.length : 0;
  const busy = active.length > 0 || queue.some((it) => it.status === "waiting");
  const totalSize = queue.reduce((s, it) => s + it.size, 0);
  const pages = docs.reduce((s, d) => s + (d.pages || 0), 0);

  const statusText = (it) =>
    it.status === "waiting" ? "Waiting…"
      : it.status === "uploading" ? `Uploading ${Math.round((it.progress / 0.6) * 100)}%`
      : it.status === "indexing" ? "Reading pages & embedding…"
      : it.status === "done" ? `${it.pages} pages · ${it.chunks} chunks`
      : it.error;

  return (
    <div className="library">
      <div className="lib-head">
        <div>
          <p className="crumbs">FinDoc AI <span>›</span> Library</p>
          <h2>Documents</h2>
          <p className="muted">{docs.length} documents · {pages} pages indexed for search</p>
        </div>
        <button className="lib-btn" onClick={() => inputRef.current?.click()}>
          <span>＋</span> Add PDFs
        </button>
      </div>

      <div className="lib-grid">
        <label
          className={`stage-card ${drag ? "drag" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
        >
          <input ref={inputRef} type="file" accept="application/pdf" multiple hidden onChange={(e) => addFiles(e.target.files)} />
          <span className="stage-chip">☁ {busy ? "Uploading to your library" : drag ? "Drop to upload" : "Drop PDFs anywhere here"}</span>
          <Cloud active={busy || drag} />
          <div className="stage-foot">
            <span className="types"><b>PDF</b> annual reports · factsheets · statements</span>
            <span>Up to {MAX_MB} MB each</span>
          </div>
        </label>

        <aside className="queue-card">
          <div className="queue-top">
            <h3>Uploading files</h3>
            <span className="pill-ok">● Auto-indexed</span>
          </div>
          <p className="muted small">{queue.length} files · {fmtSize(totalSize)}</p>

          <ul className="queue">
            {queue.length === 0 && (
              <li className="queue-empty">
                <span>⇪</span>
                Files you add show up here with live progress.
              </li>
            )}
            {queue.map((it) => (
              <li key={it.id} className={`q-item ${it.status}`}>
                <div className="q-icon">PDF</div>
                <div className="q-text">
                  <strong title={it.name}>{it.name}</strong>
                  <span>{fmtSize(it.size)} · {statusText(it)}</span>
                  {(it.status === "uploading" || it.status === "indexing") && (
                    <div className={`q-bar ${it.status}`}><i style={{ width: `${Math.max(6, it.progress * 100)}%` }} /></div>
                  )}
                </div>
                <div className="q-state">
                  {it.status === "done" ? <span className="tick">✓</span>
                    : it.status === "failed" ? <span className="cross">!</span>
                    : <Ring value={it.status === "indexing" ? 0.3 : it.progress} spin={it.status === "indexing"} />}
                </div>
              </li>
            ))}
          </ul>

          <div className="overall">
            <div className="overall-fill" style={{ width: `${(busy ? overall : doneCount ? 1 : 0) * 100}%` }} />
            <span>
              {busy ? `Uploading ${Math.min(finished + 1, jobs.length)} of ${jobs.length}`
                : doneCount ? `All done · ${doneCount} added` : "Ready for your PDFs"}
            </span>
            <b>{busy ? `${Math.round(overall * 100)}%` : doneCount ? "✓" : "⇪"}</b>
          </div>
        </aside>
      </div>

      <div className="recent-head">
        <h3>Recent in library <span className="count">{docs.length}</span></h3>
      </div>
      {docs.length === 0 ? (
        <p className="muted">No documents yet — drop a PDF on the cloud above.</p>
      ) : (
        <div className="recent">
          {[...docs].reverse().map((d, i) => (
            <div key={d.id} className={`doc-card ${busyId === d.id ? "busy" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
              <Thumb doc={d} />
              <div className="doc-meta">
                <strong title={d.name}>{d.name}</strong>
                <span>{busyId === d.id ? "Updating…" : `${d.pages} pages · ${d.chunks} chunks`}</span>
              </div>
              {confirmId === d.id ? (
                <div className="card-confirm">
                  Delete?
                  <button className="yes" onClick={() => { setConfirmId(null); onDelete(d); }}>Yes</button>
                  <button onClick={() => setConfirmId(null)}>No</button>
                </div>
              ) : (
                <div className="card-actions">
                  <button onClick={() => onAsk(d)} title="Ask about this document">Ask</button>
                  <label title="Replace with a new version">
                    ⟳
                    <input type="file" accept="application/pdf" hidden
                           onChange={(e) => { onReplace(d, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  <button className="danger" onClick={() => setConfirmId(d.id)} title="Delete">🗑</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}