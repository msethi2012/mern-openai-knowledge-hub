import test from "node:test";
import assert from "node:assert/strict";
import { KnowledgeRepository } from "../server/models/document.ts";
import { OpenAIClient, deterministicEmbedding } from "../server/ai/openaiClient.ts";
import { RagService, chunkText, cosineSimilarity } from "../server/services/ragService.ts";

test("chunkText splits multi-paragraph documents within char budget", () => {
  const chunks = chunkText("Para one about MongoDB.\n\nPara two about OpenAI RAG.", 30);
  assert.equal(chunks.length, 2);
});

test("deterministicEmbedding produces unit-normalized vectors", () => {
  const v = deterministicEmbedding("GraphQL federation and MongoDB");
  const norm = Math.sqrt(v.reduce((acc, n) => acc + n * n, 0));
  assert.ok(Math.abs(norm - 1) < 0.01);
  assert.equal(cosineSimilarity(v, v), 1);
});

test("RagService ingests documents and returns grounded citations in offline mock mode", async () => {
  const repo = new KnowledgeRepository();
  const ai = new OpenAIClient({ mockMode: true });
  const rag = new RagService(repo, ai);

  await rag.ingestDocument({
    title: "MongoDB Indexing Guide",
    source: "internal-wiki",
    content: "Compound indexes on tenantId and createdAt accelerate MongoDB aggregation pipelines.",
    tags: ["mongodb", "architecture"]
  });

  const res = await rag.ask("sess-1", "How do compound indexes help MongoDB?");
  assert.equal(res.provider, "openai-mock");
  assert.ok(res.citations.length >= 1);
  assert.equal(res.citations[0].title, "MongoDB Indexing Guide");
  assert.equal(repo.getSession("sess-1")?.turns.length, 2);
});
