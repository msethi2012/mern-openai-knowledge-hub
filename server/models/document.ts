import crypto from "node:crypto";

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  index: number;
  text: string;
  embedding: number[];
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  source: string;
  tags: string[];
  content: string;
  chunks: KnowledgeChunk[];
  createdAt: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  citations?: { documentId: string; title: string; score: number }[];
  timestamp: string;
}

export interface ChatSession {
  id: string;
  turns: ChatTurn[];
  updatedAt: string;
}

export const MONGOOSE_COLLECTION_SPEC = {
  documents: {
    collection: "knowledge_documents",
    indexes: [{ title: "text", content: "text" }, { tags: 1 }]
  },
  sessions: {
    collection: "chat_sessions",
    indexes: [{ updatedAt: -1 }]
  }
} as const;

export class KnowledgeRepository {
  private docs = new Map<string, KnowledgeDocument>();
  private sessions = new Map<string, ChatSession>();
  public readonly mongoUri: string;

  constructor(mongoUri = process.env.MONGODB_URI ?? "mongodb://localhost:27017/mern_openai_hub") {
    this.mongoUri = mongoUri;
  }

  saveDocument(doc: Omit<KnowledgeDocument, "id" | "createdAt"> & { id?: string }): KnowledgeDocument {
    const record: KnowledgeDocument = {
      ...doc,
      id: doc.id ?? crypto.randomUUID(),
      createdAt: new Date().toISOString()
    };
    this.docs.set(record.id, record);
    return record;
  }

  listDocuments(tag?: string): KnowledgeDocument[] {
    const all = Array.from(this.docs.values());
    if (!tag) return all;
    return all.filter((d) => d.tags.includes(tag.toLowerCase()));
  }

  getDocument(id: string): KnowledgeDocument | undefined {
    return this.docs.get(id);
  }

  getAllChunks(): { doc: KnowledgeDocument; chunk: KnowledgeChunk }[] {
    const out: { doc: KnowledgeDocument; chunk: KnowledgeChunk }[] = [];
    for (const doc of this.docs.values()) {
      for (const chunk of doc.chunks) {
        out.push({ doc, chunk });
      }
    }
    return out;
  }

  appendTurn(sessionId: string, turn: Omit<ChatTurn, "timestamp">): ChatSession {
    const existing = this.sessions.get(sessionId) ?? {
      id: sessionId,
      turns: [],
      updatedAt: new Date().toISOString()
    };
    existing.turns.push({ ...turn, timestamp: new Date().toISOString() });
    existing.updatedAt = new Date().toISOString();
    this.sessions.set(sessionId, existing);
    return existing;
  }

  getSession(sessionId: string): ChatSession | undefined {
    return this.sessions.get(sessionId);
  }
}
