import os

from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://findoc:findoc@localhost:5432/findoc")
# Any OpenAI-compatible API works. Default: Google Gemini free tier.
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai/")
CHAT_MODEL = os.getenv("CHAT_MODEL", "gemini-flash-latest")
EMBED_MODEL = os.getenv("EMBED_MODEL", "gemini-embedding-001")
EMBED_DIM = int(os.getenv("EMBED_DIM", "768"))  # pgvector HNSW index supports up to 2000

CHUNK_SIZE = 2000      # characters per chunk (about 500 tokens)
CHUNK_OVERLAP = 300    # characters shared between neighbouring chunks
TOP_K = 5              # chunks sent to the LLM
CANDIDATES = 20        # chunks taken from each search before merging