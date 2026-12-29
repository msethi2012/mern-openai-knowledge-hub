import React, { useState } from "react";
import { HubApiClient, type ChatResponse } from "../api/hubClient.ts";

export interface ChatWorkspaceProps {
  apiBaseUrl?: string;
  sessionId?: string;
}

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  apiBaseUrl = "http://localhost:4001",
  sessionId = "architect-session"
}) => {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const client = new HubApiClient(apiBaseUrl);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    try {
      const reply = await client.ask(sessionId, question);
      setHistory((prev) => [...prev, reply]);
      setQuestion("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="hub-workspace">
      <header>
        <h2>MERN OpenAI Knowledge Hub</h2>
      </header>
      <div className="hub-messages">
        {history.map((item, idx) => (
          <article key={idx} className="hub-reply">
            <p>{item.answer}</p>
            {item.citations.length > 0 && (
              <ul>
                {item.citations.map((c) => (
                  <li key={c.documentId}>{c.title} (score: {c.score})</li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      <form onSubmit={onSubmit}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about your ingested architecture docs..."
          disabled={loading}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Thinking..." : "Ask"}
        </button>
      </form>
    </section>
  );
};
