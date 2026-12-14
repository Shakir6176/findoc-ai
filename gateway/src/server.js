// FinDoc AI gateway: the browser talks only to this server.
// - forwards requests to the Python AI service
// - rate limits (protects the free Gemini quota)
// - checks uploads (PDF only, max 10 MB)
// - serves the built React app
import express from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = process.env.PORT || 3000;
const AI_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";
const MAX_MB = 10;

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "20kb" }));

// ---------- rate limits ----------
const askLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.ASK_PER_MINUTE || 4),
  message: { error: "Too many questions. Please wait a minute and try again." },
});
const uploadLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.UPLOADS_PER_HOUR || 10),
  message: { error: "Upload limit reached. Please try again later." },
});

// ---------- helper ----------
async function forward(res, url, options = {}) {
  try {
    const r = await fetch(url, { ...options, signal: AbortSignal.timeout(300_000) });
    const text = await r.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      body = { error: text || `AI service returned ${r.status}` };
    }
    if (r.status >= 500) body = { error: "The AI service failed (often the free LLM limit). Try again in a minute." };
    res.status(r.status).json(body);
  } catch (err) {
    console.error("AI service error:", err.message);
    res.status(502).json({ error: "AI service is not reachable." });
  }
}

// ---------- routes ----------
app.get("/api/health", async (_req, res) => {
  try {
    const r = await fetch(`${AI_URL}/health`, { signal: AbortSignal.timeout(5000) });
    res.json({ gateway: "ok", ai_service: r.ok ? "ok" : "down" });
  } catch {
    res.json({ gateway: "ok", ai_service: "down" });
  }
});

app.get("/api/documents", (_req, res) => forward(res, `${AI_URL}/documents`));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf")
      ? cb(null, true)
      : cb(new Error("Only PDF files are allowed.")),
});

// check the upload, then send the PDF on to the AI service
function sendPdf(req, res, url, method) {
  upload.single("file")(req, res, (err) => {
    if (err) {
      const msg = err.code === "LIMIT_FILE_SIZE" ? `PDF must be under ${MAX_MB} MB.` : err.message;
      return res.status(400).json({ error: msg });
    }
    if (!req.file) return res.status(400).json({ error: "Please choose a PDF file." });
    const form = new FormData();
    form.append("file", new Blob([req.file.buffer], { type: "application/pdf" }), req.file.originalname);
    forward(res, url, { method, body: form });
  });
}

const validId = (req, res, next) =>
  /^\d+$/.test(req.params.id) ? next() : res.status(400).json({ error: "Invalid document id." });

// upload a new document
app.post("/api/ingest", uploadLimit, (req, res) => sendPdf(req, res, `${AI_URL}/ingest`, "POST"));

// replace a document with a new version of the PDF
app.put("/api/documents/:id", uploadLimit, validId, (req, res) =>
  sendPdf(req, res, `${AI_URL}/documents/${req.params.id}`, "PUT"));

// delete a document and all its chunks
app.delete("/api/documents/:id", validId, (req, res) =>
  forward(res, `${AI_URL}/documents/${req.params.id}`, { method: "DELETE" }));

// ask a question (agent mode or basic RAG)
app.post("/api/ask", askLimit, (req, res) => {
  const question = String(req.body?.question || "").trim();
  if (question.length < 3 || question.length > 500) {
    return res.status(400).json({ error: "Question must be 3 to 500 characters." });
  }
  const route = req.body?.mode === "basic" ? "/ask" : "/agent/ask";
  forward(res, `${AI_URL}${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
});

// ---------- React app ----------
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
app.use(express.static(publicDir));
app.get("*", (_req, res) => res.sendFile(path.join(publicDir, "index.html")));

app.listen(PORT, () => console.log(`Gateway on http://localhost:${PORT} -> AI service ${AI_URL}`));