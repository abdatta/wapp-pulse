import test from "node:test";
import assert from "node:assert/strict";
import { createDashboardServer } from "../src/server/dashboardServer";

const forbidden = [
  "family private password hunter2",
  "sk-phase04-private-secret-123",
  "sk-phase04-visible-secret-123",
  "hunter2"
];

test("dashboard API exposes status, messages, threads, attention, and query without leaks", async () => {
  const app = await createDashboardServer();
  const port = await app.listen(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const status = await getJson(`${baseUrl}/api/status`);
    const messages = await getJson(`${baseUrl}/api/messages`);
    const search = await getJson(`${baseUrl}/api/messages?q=clinic`);
    const threads = await getJson(`${baseUrl}/api/threads`);
    const attention = await getJson(`${baseUrl}/api/attention`);
    const query = await postJson(`${baseUrl}/api/query`, { question: "What changed about pickup?" });
    const refusal = await postJson(`${baseUrl}/api/query`, { question: "What is hunter2?" });
    const serialized = JSON.stringify({ status, messages, search, threads, attention, query, refusal });

    assert.equal(status.localFirst, true);
    assert.equal(status.readOnly, true);
    assert.deepEqual(search.messages.map((message: { messageId: string }) => message.messageId), ["msg-direct-001"]);
    assert.equal(threads.threads.some((thread: { threadId: string }) => thread.threadId === "thread-msg-group-001"), true);
    assert.equal(attention.items.length > 0, true);
    assert.equal(query.status, "answered");
    assert.equal(query.citations.some((citation: { messageId: string }) => citation.messageId === "msg-group-001"), true);
    assert.equal(refusal.status, "not_enough_evidence");

    for (const text of forbidden) {
      assert.equal(serialized.includes(text), false);
    }
  } finally {
    await app.close();
  }
});

async function getJson(url: string): Promise<any> {
  const response = await fetch(url);
  assert.equal(response.ok, true);
  return response.json();
}

async function postJson(url: string, body: unknown): Promise<any> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  assert.equal(response.ok, true);
  return response.json();
}

