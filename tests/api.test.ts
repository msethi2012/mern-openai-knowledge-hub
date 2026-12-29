import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createHubApp } from "../server/app.ts";

test("HTTP API end-to-end: health, document ingest, grounded chat, and session history", async () => {
  const { server } = createHubApp();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/health`).then((r) => r.json() as Promise<{ status: string; mockMode: boolean }>);
    assert.equal(health.status, "ok");
    assert.equal(health.mockMode, true);

    const badDoc = await fetch(`${base}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "" })
    });
    assert.equal(badDoc.status, 400);

    const created = await fetch(`${base}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Express Security Checklist",
        source: "secops",
        content: "Always enforce correlation IDs, schema validation, and least-privilege MongoDB roles.",
        tags: ["express", "security"]
      })
    });
    assert.equal(created.status, 201);

    const chatRes = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: "e2e-1", question: "What does Express security require?" })
    });
    assert.equal(chatRes.status, 200);
    const chatJson = (await chatRes.json()) as { answer: string; citations: { title: string }[] };
    assert.ok(chatJson.answer.includes("OpenAI Mock"));
    assert.equal(chatJson.citations[0].title, "Express Security Checklist");

    const sessionRes = await fetch(`${base}/api/sessions/e2e-1`);
    assert.equal(sessionRes.status, 200);
    const sessionJson = (await sessionRes.json()) as { turns: unknown[] };
    assert.equal(sessionJson.turns.length, 2);
  } finally {
    server.close();
  }
});

test("malformed or non-object JSON bodies get a 400 instead of a 500", async () => {
  const { server } = createHubApp();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;

  try {
    const broken = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ question: oops"
    });
    assert.equal(broken.status, 400);
    assert.deepEqual(await broken.json(), { error: "request body must be valid JSON" });

    const arrayBody = await fetch(`${base}/api/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(["not", "an", "object"])
    });
    assert.equal(arrayBody.status, 400);
    assert.deepEqual(await arrayBody.json(), { error: "request body must be a JSON object" });
  } finally {
    server.close();
  }
});
