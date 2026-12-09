"""Database connection and table setup (PostgreSQL + pgvector)."""
from contextlib import contextmanager

import psycopg
from pgvector.psycopg import register_vector

from .config import DATABASE_URL, EMBED_DIM

SCHEMA = f"""
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    pages       INT  NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chunks (
    id           SERIAL PRIMARY KEY,
    document_id  INT  NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    page         INT  NOT NULL,
    chunk_index  INT  NOT NULL,
    content      TEXT NOT NULL,
    embedding    vector({EMBED_DIM}) NOT NULL,
    tsv          tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED
);

CREATE INDEX IF NOT EXISTS chunks_embedding_idx
    ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);
"""


@contextmanager
def get_conn():
    with psycopg.connect(DATABASE_URL) as conn:
        register_vector(conn)
        yield conn


def init_db() -> None:
    # The extension must exist before register_vector can find the type.
    with psycopg.connect(DATABASE_URL, autocommit=True) as conn:
        conn.execute("CREATE EXTENSION IF NOT EXISTS vector;")
    with get_conn() as conn:
        conn.execute(SCHEMA)
        conn.commit()