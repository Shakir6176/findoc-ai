"""Hybrid search: vector search + keyword search, merged with Reciprocal Rank Fusion."""
import numpy as np

from .config import CANDIDATES, TOP_K
from .db import get_conn
from .llm import embed

RRF_K = 60  # standard constant for Reciprocal Rank Fusion


def _doc_filter(document_id: int | None) -> tuple[str, list]:
    return ("AND c.document_id = %s", [document_id]) if document_id else ("", [])


def vector_search(conn, query_vec, document_id=None, limit=CANDIDATES) -> list[int]:
    where, params = _doc_filter(document_id)
    sql = f"""
        SELECT c.id FROM chunks c
        WHERE TRUE {where}
        ORDER BY c.embedding <=> %s
        LIMIT %s
    """
    return [r[0] for r in conn.execute(sql, [*params, np.array(query_vec), limit]).fetchall()]


def keyword_search(conn, question, document_id=None, limit=CANDIDATES) -> list[int]:
    where, params = _doc_filter(document_id)
    sql = f"""
        SELECT c.id FROM chunks c, websearch_to_tsquery('english', %s) q
        WHERE c.tsv @@ q {where}
        ORDER BY ts_rank_cd(c.tsv, q) DESC
        LIMIT %s
    """
    return [r[0] for r in conn.execute(sql, [question, *params, limit]).fetchall()]


def rrf_merge(*ranked_lists: list[int], k: int = RRF_K) -> list[int]:
    scores: dict[int, float] = {}
    for ranked in ranked_lists:
        for rank, chunk_id in enumerate(ranked):
            scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (k + rank + 1)
    return sorted(scores, key=scores.get, reverse=True)


def hybrid_search(question: str, document_id: int | None = None, top_k: int = TOP_K) -> list[dict]:
    query_vec = embed([question])[0]
    with get_conn() as conn:
        v_ids = vector_search(conn, query_vec, document_id)
        k_ids = keyword_search(conn, question, document_id)
        top_ids = rrf_merge(v_ids, k_ids)[:top_k]
        if not top_ids:
            return []
        rows = conn.execute(
            "SELECT c.id, c.page, c.content, d.name FROM chunks c "
            "JOIN documents d ON d.id = c.document_id WHERE c.id = ANY(%s)",
            [top_ids],
        ).fetchall()
    by_id = {r[0]: {"chunk_id": r[0], "page": r[1], "content": r[2], "document": r[3]} for r in rows}
    return [
        {**by_id[i], "in_vector": i in v_ids, "in_keyword": i in k_ids}
        for i in top_ids
        if i in by_id
    ]