import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { KnowledgeRepository } from "./models/document.ts";
import { OpenAIClient } from "./ai/openaiClient.ts";
import { RagService } from "./services/ragService.ts";
import { ObservabilityTracker, attachCorrelationId, sendJson } from "./middleware/observability.ts";

class BadRequestError extends Error {}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  if (chunks.length === 0) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new BadRequestError("request body must be valid JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new BadRequestError("request body must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

export function createHubApp() {
  const repo = new KnowledgeRepository();
  const ai = new OpenAIClient();
  const rag = new RagService(repo, ai);
  const metrics = new ObservabilityTracker();

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const start = performance.now();
    attachCorrelationId(req, res);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-correlation-id");

    const url = new URL(req.url ?? "/", "http://localhost");
    const method = req.method ?? "GET";

    const finish = (status: number, body: unknown) => {
      metrics.record(status, performance.now() - start);
      sendJson(res, status, body);
    };

    try {
      if (method === "GET" && url.pathname === "/health") {
        return finish(200, { status: "ok", mockMode: ai.isMock, metrics: metrics.snapshot() });
      }
      if (method === "GET" && url.pathname === "/api/documents") {
        const tag = url.searchParams.get("tag") ?? undefined;
        const docs = repo.listDocuments(tag).map((d) => ({
          id: d.id,
          title: d.title,
          source: d.source,
          tags: d.tags,
          chunkCount: d.chunks.length,
          createdAt: d.createdAt
        }));
        return finish(200, { count: docs.length, documents: docs });
      }
      if (method === "POST" && url.pathname === "/api/documents") {
        const body = await readJsonBody(req);
        if (typeof body.title !== "string" || typeof body.content !== "string" || !body.title.trim() || !body.content.trim()) {
          return finish(400, { error: "title and content are required" });
        }
        const doc = await rag.ingestDocument({
          title: body.title,
          source: typeof body.source === "string" ? body.source : "manual-upload",
          content: body.content,
          tags: Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === "string") : []
        });
        return finish(201, { id: doc.id, title: doc.title, chunkCount: doc.chunks.length });
      }
      if (method === "POST" && url.pathname === "/api/chat") {
        const body = await readJsonBody(req);
        if (typeof body.question !== "string" || !body.question.trim()) {
          return finish(400, { error: "question is required" });
        }
        const sessionId = typeof body.sessionId === "string" && body.sessionId.trim() ? body.sessionId : "default-session";
        const result = await rag.ask(sessionId, body.question);
        return finish(200, result);
      }
      if (method === "GET" && url.pathname.startsWith("/api/sessions/")) {
        const sessionId = decodeURIComponent(url.pathname.slice("/api/sessions/".length));
        const session = repo.getSession(sessionId);
        if (!session) return finish(404, { error: "session not found" });
        return finish(200, session);
      }
      return finish(404, { error: "route not found" });
    } catch (err) {
      if (err instanceof BadRequestError) return finish(400, { error: err.message });
      return finish(500, { error: err instanceof Error ? err.message : "internal error" });
    }
  };

  return { server: http.createServer(handler), repo, rag, metrics };
}
