import { useEffect, useRef, useState } from "react";

// "Fin": a liquid AI core that floats, morphs, catches the light where the mouse is
// and talks through a speech bubble (optionally out loud).
const LINES = [
  "Hi, I'm Fin! Upload a financial PDF and ask me anything about it.",
  "I search every page, so each answer comes with page numbers.",
  "Need maths? I use a calculator tool, so numbers stay exact.",
  "I won't give buy or sell advice, but I'll explain what the report says.",
  "Try: \"How much did net profit grow?\"",
];

export default function Assistant({ hasDocs }) {
  const [line, setLine] = useState(0);
  const [shown, setShown] = useState("");
  const [talking, setTalking] = useState(false);
  const [voice, setVoice] = useState(false);
  const [eyes, setEyes] = useState({ x: 0, y: 0 });
  const orbRef = useRef(null);

  const lines = hasDocs ? LINES : [LINES[0], "Start by dropping a PDF in the upload box on the left.", ...LINES.slice(1)];
  const text = lines[line % lines.length];

  // typewriter effect, then pause, then next line
  useEffect(() => {
    let i = 0;
    setShown("");
    setTalking(true);
    const type = setInterval(() => {
      i += 1;
      setShown(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(type);
        setTalking(false);
      }
    }, 28);
    const next = setTimeout(() => setLine((l) => l + 1), text.length * 28 + 3200);
    return () => { clearInterval(type); clearTimeout(next); };
  }, [text]);

  // read the line out loud when voice is on
  useEffect(() => {
    if (!voice || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.05;
    u.pitch = 1.1;
    window.speechSynthesis.speak(u);
    return () => window.speechSynthesis.cancel();
  }, [text, voice]);

  // the highlight follows the mouse
  useEffect(() => {
    const move = (e) => {
      const r = orbRef.current?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 300);
      setEyes({ x: (dx / d) * 7 * k, y: (dy / d) * 5 * k });
    };
    window.addEventListener("mousemove", move);
    return () => window.removeEventListener("mousemove", move);
  }, []);

  return (
    <div className="assistant">
      <div className="orb-wrap" ref={orbRef} onClick={() => setLine((l) => l + 1)} title="Click me for the next tip">
        <div className={`orb ${talking ? "talking" : ""}`}>
          <div className="orb-ring" />
          <div className="orb-core" />
          <div className="orb-shine" style={{ transform: `translate(${eyes.x * 2}px, ${eyes.y * 2}px) rotate(-24deg)` }} />
        </div>
        <span className="orb-wave" />
        <span className="orb-wave w2" />
        <div className="orb-shadow" />
      </div>

      <div className="bubble">
        <span className="bubble-name">Fin</span>
        <p>{shown}<span className="caret" /></p>
        <button
          className={`voice ${voice ? "on" : ""}`}
          onClick={() => setVoice((v) => !v)}
          aria-label={voice ? "Turn voice off" : "Turn voice on"}
          title={voice ? "Voice on" : "Voice off"}
        >
          {voice ? "🔊" : "🔈"}
        </button>
      </div>
    </div>
  );
}