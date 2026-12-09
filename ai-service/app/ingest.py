"""Read a PDF page by page, split into overlapping chunks, embed, store."""
import io
import re

from pypdf import PdfReader

from .config import CHUNK_OVERLAP, CHUNK_SIZE
from .db import get_conn
from .llm import embed


def read_pdf_pages(data: bytes) -> list[str]:
    reader = PdfReader(io.BytesIO(data))
    pages = []
    for page in reader.pages:
        text = page.extract_text() or ""
        text = re.sub(r"[ \t]+", " ", text)
        text = re.sub(r"\n{3,}", "\n\n", text).strip()
        pages.append(text)
    return pages


def split_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text into chunks of about `size` characters, cutting at a space when possible."""
    if len(text) <= size:
        return [text] if text else []
    chunks, start = [], 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            space = text.rfind(" ", start + size // 2, end)
            if space != -1:
                end = space
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


def ingest_pdf(name: str, data: bytes) -> dict:
    pages = read_pdf_pages(data)
    rows = []  # (page, chunk_index, content)
    for page_no, text in enumerate(pages, start=1):
        for i, chunk in enumerate(split_text(text)):
            rows.append((page_no, i, chunk))
    if not rows:
        raise ValueError("No text found in this PDF. Scanned PDFs need OCR first.")

    vectors = embed([r[2] for r in rows])

    with get_conn() as conn:
        doc_id = conn.execute(
            "INSERT INTO documents (name, pages) VALUES (%s, %s) RETURNING id",
            (name, len(pages)),
        ).fetchone()[0]
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO chunks (document_id, page, chunk_index, content, embedding) "
                "VALUES (%s, %s, %s, %s, %s)",
                [(doc_id, p, i, c, v) for (p, i, c), v in zip(rows, vectors)],
            )
        conn.commit()
    return {"document_id": doc_id, "name": name, "pages": len(pages), "chunks": len(rows)}