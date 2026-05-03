import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { URL } from "node:url";
import { answerQuestion } from "../query/aiQuery";
import { LocalMessageStore } from "../storage/localStore";
import {
  createSeededDashboardStore,
  toDashboardAttentionItem,
  toDashboardMessage,
  toDashboardThread
} from "./dashboardData";
import { dashboardCss, dashboardHtml, dashboardJs } from "./staticAssets";

export type DashboardServer = {
  server: Server;
  store: LocalMessageStore;
  listen(port?: number, host?: string): Promise<number>;
  close(): Promise<void>;
};

export async function createDashboardServer(store?: LocalMessageStore): Promise<DashboardServer> {
  const localStore = store ?? (await createSeededDashboardStore());
  const server = createServer((request, response) => {
    void handleRequest(localStore, request, response);
  });

  return {
    server,
    store: localStore,
    listen(port = 0, host = "127.0.0.1") {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.off("error", reject);
          const address = server.address();
          resolve(typeof address === "object" && address ? address.port : port);
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => {
          localStore.close();
          if (error) {
            reject(error);
            return;
          }
          resolve();
        });
      });
    }
  };
}

async function handleRequest(
  store: LocalMessageStore,
  request: IncomingMessage,
  response: ServerResponse
): Promise<void> {
  try {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");

    if (request.method === "GET" && url.pathname === "/") {
      send(response, 200, "text/html; charset=utf-8", dashboardHtml);
      return;
    }

    if (request.method === "GET" && url.pathname === "/styles.css") {
      send(response, 200, "text/css; charset=utf-8", dashboardCss);
      return;
    }

    if (request.method === "GET" && url.pathname === "/dashboard.js") {
      send(response, 200, "text/javascript; charset=utf-8", dashboardJs);
      return;
    }

    if (request.method === "GET" && url.pathname === "/health") {
      sendJson(response, 200, { ok: true });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/status") {
      sendJson(response, 200, {
        app: "WhatsApp Intelligence",
        localFirst: true,
        readOnly: true,
        connectorMode: "synthetic-replay",
        boundary: "Local-first · read-only · synthetic replay · private chats excluded"
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/messages") {
      const messages = store.searchMessages({
        query: url.searchParams.get("q") ?? undefined,
        threadId: url.searchParams.get("threadId") ?? undefined,
        chatId: url.searchParams.get("chatId") ?? undefined,
        senderId: url.searchParams.get("senderId") ?? undefined,
        messageId: url.searchParams.get("messageId") ?? undefined,
        limit: numberParam(url.searchParams.get("limit"), 50)
      });
      sendJson(response, 200, {
        messages: messages.map((message) => toDashboardMessage(store, message))
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/threads") {
      sendJson(response, 200, {
        threads: store.listThreads(true).map((thread) => toDashboardThread(store, thread))
      });
      return;
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/threads/")) {
      const threadId = decodeURIComponent(url.pathname.replace("/api/threads/", ""));
      const thread = store.getThread(threadId);
      if (!thread || thread.status !== "active") {
        sendJson(response, 404, { error: "thread not found" });
        return;
      }

      sendJson(response, 200, {
        thread: toDashboardThread(store, thread),
        messages: store.searchMessages({ threadId }).map((message) => toDashboardMessage(store, message))
      });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/attention") {
      const threshold = numberParam(url.searchParams.get("threshold"), 0.55);
      sendJson(response, 200, {
        items: store
          .getAttentionQueue({ threshold, targetType: "thread" })
          .map((score) => toDashboardAttentionItem(store, score))
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/query") {
      const body = await readJsonBody(request);
      const question = typeof body.question === "string" ? body.question : "";
      sendJson(response, 200, answerQuestion(store, question));
      return;
    }

    sendJson(response, 404, { error: "not found" });
  } catch (error) {
    sendJson(response, 500, { error: error instanceof Error ? error.message : "unknown error" });
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  send(response, status, "application/json; charset=utf-8", JSON.stringify(body));
}

function send(response: ServerResponse, status: number, contentType: string, body: string): void {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store"
  });
  response.end(body);
}

function numberParam(value: string | null, fallback: number): number {
  if (value === null) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function readJsonBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  return JSON.parse(raw) as Record<string, unknown>;
}

