"""Run the FinDoc AI test set against the API and score it.

Usage (API must be running on localhost:8000, sample report already uploaded):
    python eval/run_eval.py --endpoint agent --start 1 --limit 12 --sleep 40
    python eval/run_eval.py --endpoint ask --start 1 --limit 12 --sleep 20

Only the Python standard library is used, so no install is needed.
"""
import argparse
import json
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).parent
PATHS = {"ask": "/ask", "agent": "/agent/ask"}


def norm(text: str) -> str:
    return text.lower().replace(",", "")


def call(base: str, path: str, question: str, retries: int = 3) -> dict:
    body = json.dumps({"question": question}).encode()
    for attempt in range(retries):
        req = urllib.request.Request(base + path, data=body, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=300) as resp:
                return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            # 500 is often a free-tier rate limit (429) inside the service: wait and retry
            if attempt < retries - 1:
                time.sleep(60)
                continue
            return {"error": f"HTTP {e.code}"}
        except Exception as e:  # noqa: BLE001
            return {"error": str(e)}
    return {"error": "failed"}


def score(q: dict, res: dict) -> dict:
    answer = str(res.get("answer", ""))
    pages = {s.get("page") for s in res.get("sources", [])}
    correct = any(norm(e) in norm(answer) for e in q["expected"])
    hit = bool(set(q["pages"]) & pages) if q["pages"] else None
    return {"correct": correct, "retrieval_hit": hit}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--endpoint", choices=PATHS, default="agent")
    ap.add_argument("--base", default="http://localhost:8000")
    ap.add_argument("--start", type=int, default=1, help="start from question id N")
    ap.add_argument("--limit", type=int, default=0, help="only N questions")
    ap.add_argument("--sleep", type=float, default=15, help="seconds between questions (free tier limits)")
    args = ap.parse_args()

    questions = [json.loads(line) for line in (HERE / "questions.jsonl").read_text(encoding="utf-8").splitlines() if line]
    questions = [q for q in questions if q["id"] >= args.start]
    if args.limit:
        questions = questions[: args.limit]

    rows = []
    for i, q in enumerate(questions, 1):
        res = call(args.base, PATHS[args.endpoint], q["question"])
        s = score(q, res)
        rows.append({**q, **s, "answer": res.get("answer"), "error": res.get("error"),
                     "tools_used": res.get("tools_used"), "latency_ms": res.get("latency_ms")})
        mark = "PASS" if s["correct"] else "FAIL"
        print(f"[{q['id']:>2}] {mark} {q['type']:<9} {q['question'][:60]}")
        if i < len(questions):
            time.sleep(args.sleep)

    # ----- summary -----
    def pct(xs):
        xs = [x for x in xs if x is not None]
        return f"{100 * sum(xs) / len(xs):.0f}% ({sum(xs)}/{len(xs)})" if xs else "-"

    types = ["fact", "calc", "not_found", "refusal"]
    lat = sorted(r["latency_ms"] for r in rows if r.get("latency_ms"))
    summary = {
        "endpoint": PATHS[args.endpoint],
        "questions": len(rows),
        "overall_correct": pct([r["correct"] for r in rows]),
        **{f"{t}_correct": pct([r["correct"] for r in rows if r["type"] == t]) for t in types},
        "retrieval_hit_rate": pct([r["retrieval_hit"] for r in rows]),
        "errors": sum(1 for r in rows if r.get("error")),
        "latency_p50_ms": lat[len(lat) // 2] if lat else None,
    }

    out = HERE / "results"
    out.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    (out / f"{args.endpoint}_{stamp}.json").write_text(json.dumps({"summary": summary, "rows": rows}, indent=2), encoding="utf-8")

    print("\n| Metric | Value |\n|---|---|")
    for k, v in summary.items():
        print(f"| {k} | {v} |")
    print(f"\nSaved: eval/results/{args.endpoint}_{stamp}.json")
    fails = [r for r in rows if not r["correct"]]
    if fails:
        print("\nFailed questions:")
        for r in fails:
            print(f"  - #{r['id']} {r['question']}\n      got: {str(r['answer'] or r['error'])[:150]}")


if __name__ == "__main__":
    main()