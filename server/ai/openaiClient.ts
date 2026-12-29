export interface OpenAIConfig {
  apiKey?: string;
  model: string;
  embeddingModel: string;
  mockMode: boolean;
}

export interface ChatCompletionResult {
  answer: string;
  model: string;
  provider: "openai" | "openai-mock";
  usage: { promptTokens: number; completionTokens: number };
}

export function deterministicEmbedding(text: string, dims = 32): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    let hash = 2166136261;
    for (let i = 0; i < token.length; i++) {
      hash ^= token.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const bucket = Math.abs(hash) % dims;
    vec[bucket] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

export class OpenAIClient {
  private readonly cfg: OpenAIConfig;

  constructor(cfg?: Partial<OpenAIConfig>) {
    const apiKey = cfg?.apiKey ?? process.env.OPENAI_API_KEY;
    const isPlaceholder = !apiKey || apiKey.startsWith("your-");
    this.cfg = {
      apiKey: isPlaceholder ? undefined : apiKey,
      model: cfg?.model ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini",
      embeddingModel: cfg?.embeddingModel ?? process.env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small",
      mockMode: cfg?.mockMode ?? (process.env.AI_MOCK_MODE !== "false" || isPlaceholder)
    };
  }

  get isMock(): boolean {
    return this.cfg.mockMode;
  }

  async embed(text: string): Promise<number[]> {
    if (this.cfg.mockMode) {
      return deterministicEmbedding(text);
    }
    const res = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.cfg.apiKey}`
      },
      body: JSON.stringify({ model: this.cfg.embeddingModel, input: text })
    });
    if (!res.ok) throw new Error(`OpenAI embeddings error: ${res.status}`);
    const data = (await res.json()) as { data: { embedding: number[] }[] };
    return data.data[0].embedding;
  }

  async chat(prompt: string, contextSnippets: string[]): Promise<ChatCompletionResult> {
    if (this.cfg.mockMode) {
      const summary = contextSnippets.length > 0
        ? `Based on ${contextSnippets.length} knowledge chunk(s): ${contextSnippets[0].slice(0, 180)}`
        : "No matching knowledge base documents were found for this query.";
      const answer = `[OpenAI Mock | ${this.cfg.model}] ${summary} (Query: "${prompt.trim()}")`;
      return {
        answer,
        model: this.cfg.model,
        provider: "openai-mock",
        usage: {
          promptTokens: Math.ceil((prompt.length + contextSnippets.join(" ").length) / 4),
          completionTokens: Math.ceil(answer.length / 4)
        }
      };
    }

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.cfg.apiKey}`
      },
      body: JSON.stringify({
        model: this.cfg.model,
        temperature: 0.2,
        messages: [
          { role: "system", content: "Answer strictly using the provided knowledge snippets and cite titles." },
          { role: "user", content: `Context:\n${contextSnippets.join("\n---\n")}\n\nQuestion: ${prompt}` }
        ]
      })
    });
    if (!res.ok) throw new Error(`OpenAI chat error: ${res.status}`);
    const data = (await res.json()) as {
      choices: { message: { content: string } }[];
      usage?: { prompt_tokens: number; completion_tokens: number };
    };
    return {
      answer: data.choices[0].message.content,
      model: this.cfg.model,
      provider: "openai",
      usage: {
        promptTokens: data.usage?.prompt_tokens ?? 0,
        completionTokens: data.usage?.completion_tokens ?? 0
      }
    };
  }
}
