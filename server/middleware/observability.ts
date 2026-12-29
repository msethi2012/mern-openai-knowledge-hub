import crypto from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

export interface RequestMetrics {
  totalRequests: number;
  errorCount: number;
  avgLatencyMs: number;
}

export class ObservabilityTracker {
  private total = 0;
  private errors = 0;
  private latencySum = 0;

  record(status: number, latencyMs: number) {
    this.total += 1;
    this.latencySum += latencyMs;
    if (status >= 400) this.errors += 1;
  }

  snapshot(): RequestMetrics {
    return {
      totalRequests: this.total,
      errorCount: this.errors,
      avgLatencyMs: this.total === 0 ? 0 : Number((this.latencySum / this.total).toFixed(2))
    };
  }
}

export function attachCorrelationId(req: IncomingMessage, res: ServerResponse): string {
  const id = (req.headers["x-correlation-id"] as string) || crypto.randomUUID();
  res.setHeader("x-correlation-id", id);
  return id;
}

export function sendJson(res: ServerResponse, status: number, payload: unknown) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(body);
}
