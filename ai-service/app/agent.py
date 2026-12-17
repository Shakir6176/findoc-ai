"""LangGraph agent: guardrail -> (LLM <-> tools) -> grounding check.

Graph:
    input_guard --(advice)--> END (refusal)
         |
         v
       agent <--> tools (search_documents, calculate)
         |
         v
    grounding_check --> END

Messages are kept as the raw dicts the API returns, so Gemini's
"thought_signature" (inside tool_calls[].extra_content) is sent back
unchanged on the next turn. Gemini 3+ rejects tool calls without it.
"""
import ast
import json
import operator
import re
from typing import Annotated, TypedDict

from langgraph.graph import END, StateGraph

from .config import CHAT_MODEL
from .llm import client
from .retrieval import hybrid_search

NOT_FOUND = "Not found in the documents."
REFUSAL = (
    "I can't give personal investment advice (whether to buy, sell or hold). "
    "I can explain what the documents say, for example returns, fees or risks."
)
MAX_STEPS = 6  # stops endless tool loops

# ---------- Tools ----------

_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
        ast.Div: operator.truediv, ast.Pow: operator.pow, ast.USub: operator.neg}


def _safe_eval(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in _OPS:
        return _OPS[type(node.op)](_safe_eval(node.left), _safe_eval(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _OPS:
        return _OPS[type(node.op)](_safe_eval(node.operand))
    raise ValueError("Only numbers and + - * / ** are allowed")


def calculate(expression: str) -> str:
    try:
        value = _safe_eval(ast.parse(expression.replace(",", ""), mode="eval").body)
        return str(round(value, 4))
    except Exception as e:  # noqa: BLE001
        return f"Error: {e}"


def search_documents(query: str) -> list[dict]:
    return [{"document": r["document"], "page": r["page"], "text": r["content"]} for r in hybrid_search(query)]


TOOL_SPECS = [
    {"type": "function", "function": {
        "name": "search_documents",
        "description": "Search the uploaded financial documents. Returns passages with document name and page.",
        "parameters": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]},
    }},
    {"type": "function", "function": {
        "name": "calculate",
        "description": "Exact arithmetic, e.g. '826 - 629' or '(826 - 629) / 629 * 100'. Use for any maths.",
        "parameters": {"type": "object", "properties": {"expression": {"type": "string"}}, "required": ["expression"]},
    }},
]

SYSTEM = """You are FinDoc AI. You answer questions about the user's uploaded financial documents.
Rules:
- ALWAYS call search_documents before answering. You may search more than once with different words.
- Use ONLY facts from the search results. Cite each fact as (document, page N).
- For ANY arithmetic (growth, difference, percentage, ratio), call calculate. Never do maths in your head.
- If the documents do not contain the answer, reply exactly: "Not found in the documents."
- Never give personal investment advice.
- Answer in 1-4 short sentences."""

ADVICE_PATTERN = re.compile(
    r"\b(should i|shall i|is it (a )?good (time )?to|recommend|worth (buying|investing))\b"
    r".*\b(buy|sell|invest|hold|purchase|exit|redeem)\b|\b(buy|sell) (or|and) (hold|sell|buy)\b",
    re.IGNORECASE,
)

# ---------- Graph ----------


def _add(left: list, right: list) -> list:
    return left + right


class AgentState(TypedDict):
    messages: Annotated[list[dict], _add]
    question: str
    sources: list[dict]
    tools_used: list[str]
    steps: int
    final: str


def input_guard(state: AgentState) -> dict:
    return {"final": REFUSAL} if ADVICE_PATTERN.search(state["question"]) else {}


def agent(state: AgentState) -> dict:
    resp = client().chat.completions.create(
        model=CHAT_MODEL,
        temperature=0,
        messages=[{"role": "system", "content": SYSTEM}, *state["messages"]],
        tools=TOOL_SPECS,
    )
    # model_dump keeps unknown fields such as extra_content.google.thought_signature
    msg = resp.choices[0].message.model_dump(exclude_none=True)
    msg.setdefault("content", "")
    return {"messages": [msg], "steps": state["steps"] + 1}


def tools(state: AgentState) -> dict:
    last = state["messages"][-1]
    out, sources, used = [], list(state["sources"]), list(state["tools_used"])
    for call in last.get("tool_calls", []):
        name = call["function"]["name"]
        args = json.loads(call["function"].get("arguments") or "{}")
        used.append(name)
        if name == "search_documents":
            found = search_documents(args.get("query", state["question"]))
            sources += found
            result = json.dumps(found, ensure_ascii=False) if found else "No matching passages."
        elif name == "calculate":
            result = calculate(args.get("expression", ""))
        else:
            result = f"Unknown tool: {name}"
        out.append({"role": "tool", "tool_call_id": call["id"], "name": name, "content": result})
    return {"messages": out, "sources": sources, "tools_used": used}


def grounding_check(state: AgentState) -> dict:
    """Second LLM call: is the draft answer supported by the retrieved text? If not, say not found."""
    draft = str(state["messages"][-1].get("content") or "") if state["messages"] else ""
    if not draft or not state["sources"] or NOT_FOUND.lower() in draft.lower():
        return {"final": NOT_FOUND}
    evidence = "\n\n".join(f"({s['document']}, page {s['page']}) {s['text']}" for s in state["sources"][:8])
    try:
        verdict = client().chat.completions.create(
            model=CHAT_MODEL,
            temperature=0,
            messages=[
                {"role": "system", "content": "You check answers. Reply with only YES or NO."},
                {"role": "user", "content": (
                    f"Evidence:\n{evidence}\n\nAnswer:\n{draft}\n\n"
                    "Is every fact and number in the answer supported by the evidence "
                    "(calculations from evidence numbers count as supported)?"
                )},
            ],
        ).choices[0].message.content or ""
    except Exception:
        # Gemini busy or rate-limited: keep the cited answer, but say it was not double-checked
        return {"final": draft + "\n\n(Answer check skipped: the AI service was busy.)"}
    return {"final": draft if verdict.strip().upper().startswith("YES") else NOT_FOUND}


def after_guard(state: AgentState) -> str:
    return "end" if state.get("final") else "agent"


def after_agent(state: AgentState) -> str:
    if state["messages"][-1].get("tool_calls") and state["steps"] < MAX_STEPS:
        return "tools"
    return "check"


def build_graph():
    g = StateGraph(AgentState)
    g.add_node("input_guard", input_guard)
    g.add_node("agent", agent)
    g.add_node("tools", tools)
    g.add_node("grounding_check", grounding_check)
    g.set_entry_point("input_guard")
    g.add_conditional_edges("input_guard", after_guard, {"end": END, "agent": "agent"})
    g.add_conditional_edges("agent", after_agent, {"tools": "tools", "check": "grounding_check"})
    g.add_edge("tools", "agent")
    g.add_edge("grounding_check", END)
    return g.compile()


GRAPH = build_graph()


def run_agent(question: str) -> dict:
    state = GRAPH.invoke({
        "messages": [{"role": "user", "content": question}], "question": question,
        "sources": [], "tools_used": [], "steps": 0, "final": "",
    })
    seen, sources = set(), []
    for s in state["sources"]:
        key = (s["document"], s["page"])
        if key not in seen:
            seen.add(key)
            sources.append({"document": s["document"], "page": s["page"], "preview": s["text"][:200]})
    return {"answer": state["final"], "sources": sources, "tools_used": state["tools_used"], "steps": state["steps"]}