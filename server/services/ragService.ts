import crypto from "node:crypto";
import { KnowledgeRepository, type KnowledgeDocument } from "../models/document.ts";
import { OpenAIClient } from "../ai/openaiClient.ts";

export function chunkText(text: string, maxChars = 400): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let buffer = "";
  for (const p of paragraphs) {
    if ((buffer + " " + p).trim().length <= maxChars) {
      buffer = (buffer ? buffer + " " : "") + p;
    } else {
      if (buffer) chunks.push(buffer);
      buffer = p.length > maxChars ? p.slice(0, maxChars) : p;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(4));
}

export class RagService {
  private readonly repo: KnowledgeRepository;
  private readonly ai: OpenAIClient;

  constructor(repo: KnowledgeRepository, ai: OpenAIClient) {
    this.repo = repo;
    this.ai = ai;
  }

  async ingestDocument(input: { title: string; source: string; content: string; tags?: string[] }): Promise<KnowledgeDocument> {
    const docId = crypto.randomUUID();
    const rawChunks = chunkText(input.content);
    const chunks = [];
    for (let i = 0; i < rawChunks.length; i++) {
      chunks.push({
        id: `${docId}-c${i}`,
        documentId: docId,
        index: i,
        text: rawChunks[i],
        embedding: await this.ai.embed(rawChunks[i])
      });
    }
    return this.repo.saveDocument({
      id: docId,
      title: input.title.trim(),
      source: input.source.trim(),
      tags: (input.tags ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean),
      content: input.content.trim(),
      chunks
    });
  }

  async ask(sessionId: string, question: string, topK = 3) {
    const qEmb = await this.ai.embed(question);
    const scored = this.repo
      .getAllChunks()
      .map(({ doc, chunk }) => ({
        doc,
        chunk,
        score: cosineSimilarity(qEmb, chunk.embedding)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .filter((item) => item.score > 0);

    const snippets = scored.map((s) => `[${s.doc.title}] ${s.chunk.text}`);
    const completion = await this.ai.chat(question, snippets);
    const citations = scored.map((s) => ({
      documentId: s.doc.id,
      title: s.doc.title,
      score: s.score
    }));

    this.repo.appendTurn(sessionId, { role: "user", content: question });
    this.repo.appendTurn(sessionId, { role: "assistant", content: completion.answer, citations });

    return {
      sessionId,
      answer: completion.answer,
      provider: completion.provider,
      model: completion.model,
      citations,
      usage: completion.usage
    };
  }
}
