-- Enable pgvector extension for 768-dimensional Gemini embeddings and HNSW indexing
CREATE EXTENSION IF NOT EXISTS vector;
-- Enable pgcrypto for cryptographic UUID generation if needed alongside gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;
