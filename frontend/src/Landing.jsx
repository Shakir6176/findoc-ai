import { lazy, Suspense, useEffect } from "react";
import { tiltProps } from "./Effects.jsx";
import "./Landing.css";

const Scene3D = lazy(() => import("./Scene3D.jsx"));

const GITHUB = "https://github.com/Shakir6176/findoc-ai";
const LINKEDIN = "https://www.linkedin.com/in/shakirsayyed";

const FEATURES = [
  { icon: "⌕", title: "Hybrid search", text: "Vector search and keyword search, merged with Reciprocal Rank Fusion, so exact numbers and meaning are both found." },
  { icon: "◈", title: "LangGraph agent", text: "The agent decides when to search, when to calculate and when to say the answer is not in the documents." },
  { icon: "⛨", title: "Guardrails", text: "Refuses personal investment advice, and a second check makes sure every answer is supported by the source pages." },
  { icon: "§", title: "Page citations", text: "Every answer lists the document and page numbers, so anyone can verify it in seconds." },
];

const STEPS = ["Upload PDF", "Chunk + embed", "Hybrid search", "Agent + tools", "Grounding check", "Answer with pages"];

export default function Landing() {
  // the app page locks scrolling; the landing page needs it
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "auto";
    window.scrollTo(0, 0);
    return () => { document.body.style.overflow = prev; };
  }, []);

  // reveal sections as they scroll into view
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
      { threshold: 0.15 }
    );
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className="landing">
      <div className="landing-bg" />
      <Suspense fallback={null}>
        <Scene3D />
      </Suspense>

      <nav className="nav">
        <a className="nav-brand" href="#">
          <span className="logo">F</span> FinDoc <b>AI</b>
        </a>
        <div className="nav-links">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a>
          <a className="btn small" href="#app">Launch app</a>
        </div>
      </nav>

      <section className="hero3d">
        <div className="hero-copy">
          <span className="chip">RAG · LangGraph agents · Guardrails</span>
          <h1>
            Your financial documents,<br />
            <span className="grad">answered with proof.</span>
          </h1>
          <p>
            Upload annual reports or fund factsheets and ask in plain English. FinDoc AI searches every page,
            does the maths with a calculator tool and shows the exact pages behind each answer.
          </p>
          <div className="cta">
            <a className="btn" href="#app">Launch app ➜</a>
            <a className="btn ghost" href={GITHUB} target="_blank" rel="noreferrer">View code</a>
          </div>
          <div className="scroll-hint">Scroll to explore <span>↓</span></div>
        </div>
      </section>

      <section id="features" className="section">
        <h2 className="reveal">What it does</h2>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <div key={f.title} className="feature reveal" style={{ transitionDelay: `${i * 90}ms` }} {...tiltProps(10)}>
              <span className="f-icon">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="section right">
        <h2 className="reveal">How a question is answered</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s} className="reveal" style={{ transitionDelay: `${i * 80}ms` }}>
              <span>{String(i + 1).padStart(2, "0")}</span>{s}
            </li>
          ))}
        </ol>
      </section>

      <section className="section center">
        <div className="final reveal">
          <h2>Try it on a real report</h2>
          <p>Built with FastAPI, LangGraph, PostgreSQL + pgvector, Node.js, React and Docker.</p>
          <div className="stack-row">
            {["Python", "FastAPI", "LangGraph", "pgvector", "Gemini", "Node.js", "React", "Three.js", "Docker"].map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
          <a className="btn big" href="#app">Launch FinDoc AI ➜</a>
        </div>
      </section>

      <footer className="footer">
        Built by Shakir Sayyed ·{" "}
        <a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a> ·{" "}
        <a href={LINKEDIN} target="_blank" rel="noreferrer">LinkedIn</a>
      </footer>
    </div>
  );
}