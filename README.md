# MERN OpenAI Knowledge Hub

Enterprise-ready **MERN stack** (MongoDB, Express, React 18, Node.js) knowledge hub and document Q&A chatbot powered by **OpenAI** (`gpt-4o-mini` + `text-embedding-3-small`), with a deterministic offline mock mode for zero-key local development and CI.

## Architecture

```mermaid
flowchart LR
  UI[React 18 TypeScript SPA] -->|REST JSON| API[Node / Express API]
  API --> OBS[Observability & Correlation ID]
  API --> RAG[RAG Orchestrator]
  RAG --> DB[(MongoDB / In-Memory Store)]
  RAG --> OAI[OpenAI Client / Offline Mock]
```

## Quickstart

```bash
cp .env.example .env
npm test
npm start
```

## API Overview

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Service health, mock-mode indicator, and request latency metrics |
| `POST` | `/api/documents` | Ingest a document, chunk text, and store vector embeddings |
| `GET` | `/api/documents` | List indexed documents (optional `?tag=` filter) |
| `POST` | `/api/chat` | Ask a grounded question with top-K cosine retrieval and citations |
| `GET` | `/api/sessions/:id` | Retrieve conversation history for a session |

## Test Results

- **Suite:** `npm test` (`node --test tests/*.test.ts`)
- **Result:** **4/4 tests passing** (chunking, deterministic unit-normalized embeddings, grounded RAG citations, and live HTTP end-to-end API flow)

## License

MIT — see [LICENSE](./LICENSE).
