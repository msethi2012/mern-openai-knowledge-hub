export interface DocumentSummary {
  id: string;
  title: string;
  source: string;
  tags: string[];
  chunkCount: number;
}

export interface ChatResponse {
  sessionId: string;
  answer: string;
  provider: string;
  citations: { documentId: string; title: string; score: number }[];
}

export class HubApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = "http://localhost:4001") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async listDocuments(): Promise<DocumentSummary[]> {
    const res = await fetch(`${this.baseUrl}/api/documents`);
    if (!res.ok) throw new Error(`Failed to list documents: ${res.status}`);
    const data = (await res.json()) as { documents: DocumentSummary[] };
    return data.documents;
  }

  async ask(sessionId: string, question: string): Promise<ChatResponse> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, question })
    });
    if (!res.ok) throw new Error(`Chat failed: ${res.status}`);
    return (await res.json()) as ChatResponse;
  }
}
