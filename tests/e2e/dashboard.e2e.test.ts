import test from "node:test";
import assert from "node:assert/strict";
import { createDashboardServer } from "../../src/server/dashboardServer";

const forbidden = [
  "family private password hunter2",
  "sk-phase04-private-secret-123",
  "sk-phase04-visible-secret-123",
  "hunter2"
];

test("dashboard shell and API support seeded replay workflow", async () => {
  const app = await createDashboardServer();
  const port = await app.listen(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const html = await getText(`${baseUrl}/`);
    const css = await getText(`${baseUrl}/styles.css`);
    const js = await getText(`${baseUrl}/dashboard.js`);
    const messages = await getJson(`${baseUrl}/api/messages?q=pickup`);
    const thread = await getJson(`${baseUrl}/api/threads/thread-msg-group-001`);
    const answer = await postJson(`${baseUrl}/api/query`, { question: "What do I need to do today?" });
    const unsupported = await postJson(`${baseUrl}/api/query`, { question: "What did my dentist say about tomorrow?" });
    const serialized = JSON.stringify({ html, css, js, messages, thread, answer, unsupported });

    assert.equal(html.includes("<h1>WhatsApp Intelligence</h1>"), true);
    assert.equal(html.includes("id=\"searchForm\""), true);
    assert.equal(js.includes("/api/messages"), true);
    assert.equal(js.includes("/api/query"), true);
    assert.equal(css.includes("@media (max-width: 920px)"), true);
    assert.equal(css.includes("@media (max-width: 480px)"), true);
    assert.deepEqual(messages.messages.map((message: { messageId: string }) => message.messageId), ["msg-group-001"]);
    assert.deepEqual(
      thread.messages.map((message: { messageId: string }) => message.messageId),
      ["msg-group-delayed-001", "msg-group-001"]
    );
    assert.equal(answer.status, "answered");
    assert.equal(answer.citations.length > 0, true);
    assert.equal(unsupported.status, "not_enough_evidence");

    for (const text of forbidden) {
      assert.equal(serialized.includes(text), false);
    }
  } finally {
    await app.close();
  }
});

async function getText(url: string): Promise<string> {
  const response = await fetch(url);
  assert.equal(response.ok, true);
  return response.text();
}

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

