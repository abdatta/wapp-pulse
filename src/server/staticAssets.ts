export const dashboardHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>WhatsApp Intelligence</title>
    <link rel="stylesheet" href="/styles.css" />
  </head>
  <body>
    <header class="topbar">
      <div>
        <h1>WhatsApp Intelligence</h1>
        <p id="statusLine">Local-first · read-only · synthetic replay</p>
      </div>
      <form id="searchForm" class="search">
        <input id="searchInput" name="q" type="search" placeholder="Search messages" autocomplete="off" />
        <button type="submit">Search</button>
      </form>
    </header>

    <main class="layout">
      <section class="pane attention">
        <h2>Attention</h2>
        <div id="attentionList" class="list"></div>
      </section>

      <section class="pane messages">
        <h2>Messages</h2>
        <div id="messageList" class="list"></div>
      </section>

      <section class="pane threads">
        <h2>Threads</h2>
        <div id="threadList" class="list"></div>
      </section>

      <section class="pane query">
        <h2>Ask</h2>
        <form id="queryForm" class="query-form">
          <input id="queryInput" name="question" type="search" placeholder="Ask about the corpus" autocomplete="off" />
          <button type="submit">Ask</button>
        </form>
        <div id="answerBox" class="answer"></div>
      </section>
    </main>

    <script src="/dashboard.js"></script>
  </body>
</html>`;

export const dashboardCss = `:root {
  color-scheme: light;
  --ink: #1d252c;
  --muted: #5f6b76;
  --line: #d8dde3;
  --surface: #f7f8fa;
  --panel: #ffffff;
  --accent: #0f766e;
  --accent-ink: #ffffff;
  --warn: #9a3412;
  --info: #315ea8;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: var(--ink);
  background: var(--surface);
}

.topbar {
  min-height: 92px;
  display: grid;
  grid-template-columns: minmax(220px, 1fr) minmax(280px, 520px);
  gap: 16px;
  align-items: center;
  padding: 18px 22px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}

h1, h2, p {
  margin: 0;
}

h1 {
  font-size: 22px;
  font-weight: 700;
}

h2 {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0;
  margin-bottom: 10px;
}

#statusLine {
  margin-top: 4px;
  color: var(--muted);
  font-size: 13px;
}

.search,
.query-form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}

input {
  width: 100%;
  min-width: 0;
  height: 38px;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 0 11px;
  font: inherit;
  background: #fff;
}

button {
  min-width: 72px;
  height: 38px;
  border: 1px solid var(--accent);
  border-radius: 6px;
  padding: 0 14px;
  font: inherit;
  font-weight: 650;
  color: var(--accent-ink);
  background: var(--accent);
  cursor: pointer;
}

.layout {
  display: grid;
  grid-template-columns: minmax(260px, 0.9fr) minmax(320px, 1.2fr) minmax(260px, 0.9fr);
  grid-template-areas:
    "attention messages threads"
    "query query threads";
  gap: 14px;
  padding: 14px;
}

.pane {
  min-width: 0;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 14px;
}

.attention { grid-area: attention; }
.messages { grid-area: messages; }
.threads { grid-area: threads; }
.query { grid-area: query; }

.list {
  display: grid;
  gap: 8px;
}

.row {
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 10px;
  background: #fff;
}

.row strong {
  display: block;
  font-size: 13px;
  margin-bottom: 5px;
}

.row p {
  font-size: 13px;
  line-height: 1.38;
  overflow-wrap: anywhere;
}

.meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 7px;
  color: var(--muted);
  font-size: 12px;
}

.tag {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  border-radius: 999px;
  padding: 0 8px;
  background: #eef5f4;
  color: #12524d;
}

.score {
  color: var(--info);
}

.answer {
  margin-top: 10px;
}

.empty {
  color: var(--muted);
  font-size: 13px;
}

@media (max-width: 920px) {
  .topbar {
    grid-template-columns: 1fr;
  }

  .layout {
    grid-template-columns: 1fr;
    grid-template-areas:
      "attention"
      "messages"
      "threads"
      "query";
  }
}

@media (max-width: 480px) {
  .topbar,
  .layout {
    padding: 10px;
  }

  .search,
  .query-form {
    grid-template-columns: 1fr;
  }

  button {
    width: 100%;
  }
}
`;

export const dashboardJs = `"use strict";

const state = {
  messages: [],
  threads: [],
  attention: []
};

const els = {
  status: document.getElementById("statusLine"),
  attention: document.getElementById("attentionList"),
  messages: document.getElementById("messageList"),
  threads: document.getElementById("threadList"),
  searchForm: document.getElementById("searchForm"),
  searchInput: document.getElementById("searchInput"),
  queryForm: document.getElementById("queryForm"),
  queryInput: document.getElementById("queryInput"),
  answer: document.getElementById("answerBox")
};

async function api(path, options) {
  const response = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...options
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json();
}

async function load() {
  const [status, messages, threads, attention] = await Promise.all([
    api("/api/status"),
    api("/api/messages"),
    api("/api/threads"),
    api("/api/attention")
  ]);

  state.messages = messages.messages;
  state.threads = threads.threads;
  state.attention = attention.items;
  els.status.textContent = status.boundary;

  renderAttention();
  renderMessages(state.messages);
  renderThreads();
}

function renderAttention() {
  els.attention.innerHTML = state.attention.length ? "" : '<p class="empty">No attention items.</p>';
  for (const item of state.attention) {
    const thread = item.thread;
    const row = document.createElement("article");
    row.className = "row";
    row.innerHTML = \`
      <strong>\${escapeHtml(thread?.title ?? item.targetId)}</strong>
      <p class="score">Attention \${item.attention.toFixed(3)} · urgency \${item.urgency.toFixed(3)}</p>
      <div class="meta">\${item.reasons.slice(0, 4).map(reason => \`<span class="tag">\${escapeHtml(reason)}</span>\`).join("")}</div>
    \`;
    els.attention.appendChild(row);
  }
}

function renderMessages(messages) {
  els.messages.innerHTML = messages.length ? "" : '<p class="empty">No messages found.</p>';
  for (const message of messages) {
    const row = document.createElement("article");
    row.className = "row";
    row.innerHTML = \`
      <strong>\${escapeHtml(message.chatDisplayName ?? message.chatId)}</strong>
      <p>\${escapeHtml(message.text ?? "")}</p>
      <div class="meta">
        <span>\${escapeHtml(message.occurredAt)}</span>
        \${message.threadId ? \`<span class="tag">\${escapeHtml(message.threadId)}</span>\` : ""}
        \${message.score ? \`<span class="score">attention \${message.score.attention.toFixed(3)}</span>\` : ""}
      </div>
    \`;
    els.messages.appendChild(row);
  }
}

function renderThreads() {
  els.threads.innerHTML = state.threads.length ? "" : '<p class="empty">No threads.</p>';
  for (const thread of state.threads) {
    const row = document.createElement("article");
    row.className = "row";
    row.innerHTML = \`
      <strong>\${escapeHtml(thread.title)}</strong>
      <p>\${thread.messageIds.length} messages · \${escapeHtml(thread.status)}</p>
      <div class="meta">
        \${thread.rationale.slice(0, 4).map(reason => \`<span class="tag">\${escapeHtml(reason)}</span>\`).join("")}
      </div>
    \`;
    row.addEventListener("click", () => filterThread(thread.threadId));
    els.threads.appendChild(row);
  }
}

async function filterThread(threadId) {
  const result = await api("/api/messages?threadId=" + encodeURIComponent(threadId));
  renderMessages(result.messages);
}

els.searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = els.searchInput.value.trim();
  const result = await api("/api/messages?q=" + encodeURIComponent(query));
  renderMessages(result.messages);
});

els.queryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = els.queryInput.value.trim();
  if (!question) return;
  const result = await api("/api/query", {
    method: "POST",
    body: JSON.stringify({ question })
  });
  renderAnswer(result);
});

function renderAnswer(result) {
  els.answer.innerHTML = "";
  const row = document.createElement("article");
  row.className = "row";
  row.innerHTML = \`
    <strong>\${escapeHtml(result.status)}</strong>
    <p>\${escapeHtml(result.answer)}</p>
    <div class="meta">\${result.citations.map(citation => \`<span class="tag">\${escapeHtml(citation.messageId)}</span>\`).join("")}</div>
  \`;
  els.answer.appendChild(row);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

load().catch((error) => {
  els.status.textContent = error.message;
});
`;

