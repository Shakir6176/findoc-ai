"""Small wrapper around an OpenAI-compatible API (Gemini): embeddings and chat."""
from openai import OpenAI

from .config import CHAT_MODEL, EMBED_DIM, EMBED_MODEL, LLM_API_KEY, LLM_BASE_URL

# retry busy/limited Gemini calls (503/429) a few times, and never hang longer than 60 s per call
_client = OpenAI(api_key=LLM_API_KEY, base_url=LLM_BASE_URL, max_retries=4, timeout=60) if LLM_API_KEY else None


def client() -> OpenAI:
    if _client is None:
        raise RuntimeError("LLM_API_KEY is not set. Add it to your .env file.")
    return _client


def embed(texts: list[str]) -> list[list[float]]:
    """Embed many texts, 100 at a time."""
    vectors: list[list[float]] = []
    for i in range(0, len(texts), 100):
        resp = client().embeddings.create(
            model=EMBED_MODEL, input=texts[i : i + 100], dimensions=EMBED_DIM
        )
        vectors.extend(d.embedding for d in resp.data)
    return vectors


def chat(system: str, user: str) -> tuple[str, dict]:
    resp = client().chat.completions.create(
        model=CHAT_MODEL,
        temperature=0,
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
    )
    usage = resp.usage.model_dump() if resp.usage else {}
    return resp.choices[0].message.content or "", usage