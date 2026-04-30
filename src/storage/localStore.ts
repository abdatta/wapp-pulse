import { DatabaseSync } from "node:sqlite";
import type { ChatKind, InternalMessageEvent, MessageEventType } from "../events/schema";

export type IngestEventResult = {
  status: "inserted" | "duplicate" | "ignored";
  eventId: string;
};

export type StoredMessage = {
  messageId: string;
  chatId: string;
  chatKind: ChatKind;
  chatDisplayName?: string;
  senderId?: string;
  senderDisplayName?: string;
  text?: string;
  mediaKind?: string;
  occurredAt: string;
  receivedAt: string;
  updatedAt: string;
  deletedAt?: string;
  isPrivateExcluded: boolean;
  sourceEventId: string;
};

export type SearchFilters = {
  query?: string;
  chatId?: string;
  senderId?: string;
  messageId?: string;
  occurredAfter?: string;
  occurredBefore?: string;
  limit?: number;
};

export type StoreCounts = {
  events: number;
  messages: number;
  activeVisibleMessages: number;
  searchIndexedMessages: number;
};

export class LocalMessageStore {
  private readonly db: DatabaseSync;

  public constructor(location = ":memory:") {
    this.db = new DatabaseSync(location);
    this.initializeSchema();
  }

  public close(): void {
    this.db.close();
  }

  public initializeSchema(): void {
    this.db.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS chats (
        chat_id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        display_name TEXT,
        is_private_excluded INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS senders (
        sender_id TEXT PRIMARY KEY,
        display_name TEXT,
        is_user INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS events (
        event_id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        connector_name TEXT NOT NULL,
        connector_event_id TEXT,
        source TEXT NOT NULL,
        occurred_at TEXT NOT NULL,
        received_at TEXT NOT NULL,
        chat_id TEXT NOT NULL,
        sender_id TEXT,
        message_id TEXT,
        is_private_excluded INTEGER NOT NULL DEFAULT 0,
        raw_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        message_id TEXT PRIMARY KEY,
        chat_id TEXT NOT NULL,
        chat_kind TEXT NOT NULL,
        chat_display_name TEXT,
        sender_id TEXT,
        sender_display_name TEXT,
        text TEXT,
        media_kind TEXT,
        occurred_at TEXT NOT NULL,
        received_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        is_private_excluded INTEGER NOT NULL DEFAULT 0,
        source_event_id TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
        message_id UNINDEXED,
        text,
        chat_id UNINDEXED,
        sender_id UNINDEXED,
        occurred_at UNINDEXED
      );
    `);
  }

  public ingestEvent(event: InternalMessageEvent): IngestEventResult {
    const inserted = this.insertEvent(event);

    if (!inserted) {
      return { status: "duplicate", eventId: event.eventId };
    }

    this.upsertChat(event);
    this.upsertSender(event);
    this.projectMessage(event);

    return { status: "inserted", eventId: event.eventId };
  }

  public getCounts(): StoreCounts {
    return {
      events: getCount(this.db, "SELECT COUNT(*) AS count FROM events"),
      messages: getCount(this.db, "SELECT COUNT(*) AS count FROM messages"),
      activeVisibleMessages: getCount(
        this.db,
        "SELECT COUNT(*) AS count FROM messages WHERE deleted_at IS NULL AND is_private_excluded = 0"
      ),
      searchIndexedMessages: getCount(this.db, "SELECT COUNT(*) AS count FROM search_index")
    };
  }

  public getMessage(messageId: string): StoredMessage | undefined {
    const row = this.db
      .prepare(
        `SELECT
          message_id,
          chat_id,
          chat_kind,
          chat_display_name,
          sender_id,
          sender_display_name,
          text,
          media_kind,
          occurred_at,
          received_at,
          updated_at,
          deleted_at,
          is_private_excluded,
          source_event_id
        FROM messages
        WHERE message_id = ?`
      )
      .get(messageId);

    return row ? rowToStoredMessage(row) : undefined;
  }

  public listMessages(): StoredMessage[] {
    return this.db
      .prepare(
        `SELECT
          message_id,
          chat_id,
          chat_kind,
          chat_display_name,
          sender_id,
          sender_display_name,
          text,
          media_kind,
          occurred_at,
          received_at,
          updated_at,
          deleted_at,
          is_private_excluded,
          source_event_id
        FROM messages
        ORDER BY occurred_at ASC, message_id ASC`
      )
      .all()
      .map(rowToStoredMessage);
  }

  public getSearchIndexedMessageIds(): string[] {
    return this.db
      .prepare("SELECT message_id FROM search_index ORDER BY occurred_at ASC, message_id ASC")
      .all()
      .map((row) => String(row.message_id));
  }

  public searchMessages(filters: SearchFilters = {}): StoredMessage[] {
    const limit = filters.limit ?? 50;
    const params: unknown[] = [];
    const where: string[] = ["m.deleted_at IS NULL", "m.is_private_excluded = 0"];
    const hasTextQuery = typeof filters.query === "string" && filters.query.trim().length > 0;
    const from = hasTextQuery
      ? "messages m JOIN search_index s ON s.message_id = m.message_id"
      : "messages m";

    if (hasTextQuery) {
      where.push("s.text MATCH ?");
      params.push(toFtsQuery(filters.query ?? ""));
    }

    if (filters.chatId) {
      where.push("m.chat_id = ?");
      params.push(filters.chatId);
    }

    if (filters.senderId) {
      where.push("m.sender_id = ?");
      params.push(filters.senderId);
    }

    if (filters.messageId) {
      where.push("m.message_id = ?");
      params.push(filters.messageId);
    }

    if (filters.occurredAfter) {
      where.push("m.occurred_at >= ?");
      params.push(filters.occurredAfter);
    }

    if (filters.occurredBefore) {
      where.push("m.occurred_at <= ?");
      params.push(filters.occurredBefore);
    }

    params.push(limit);

    const rows = this.db
      .prepare(
        `SELECT
          m.message_id,
          m.chat_id,
          m.chat_kind,
          m.chat_display_name,
          m.sender_id,
          m.sender_display_name,
          m.text,
          m.media_kind,
          m.occurred_at,
          m.received_at,
          m.updated_at,
          m.deleted_at,
          m.is_private_excluded,
          m.source_event_id
        FROM ${from}
        WHERE ${where.join(" AND ")}
        ORDER BY m.occurred_at ASC, m.message_id ASC
        LIMIT ?`
      )
      .all(...params);

    return rows.map(rowToStoredMessage);
  }

  private insertEvent(event: InternalMessageEvent): boolean {
    const result = this.db
      .prepare(
        `INSERT OR IGNORE INTO events (
          event_id,
          event_type,
          connector_name,
          connector_event_id,
          source,
          occurred_at,
          received_at,
          chat_id,
          sender_id,
          message_id,
          is_private_excluded,
          raw_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        event.eventId,
        event.eventType,
        event.connectorName,
        event.connectorEventId ?? null,
        event.source,
        event.occurredAt,
        event.receivedAt,
        event.chat.chatId,
        event.sender?.senderId ?? null,
        event.message?.messageId ?? null,
        event.chat.isPrivateExcluded === true ? 1 : 0,
        JSON.stringify(event)
      );

    return result.changes > 0;
  }

  private upsertChat(event: InternalMessageEvent): void {
    this.db
      .prepare(
        `INSERT INTO chats (chat_id, kind, display_name, is_private_excluded)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(chat_id) DO UPDATE SET
          kind = excluded.kind,
          display_name = COALESCE(excluded.display_name, chats.display_name),
          is_private_excluded = MAX(chats.is_private_excluded, excluded.is_private_excluded)`
      )
      .run(
        event.chat.chatId,
        event.chat.kind,
        event.chat.displayName ?? null,
        event.chat.isPrivateExcluded === true ? 1 : 0
      );
  }

  private upsertSender(event: InternalMessageEvent): void {
    if (!event.sender) {
      return;
    }

    this.db
      .prepare(
        `INSERT INTO senders (sender_id, display_name, is_user)
        VALUES (?, ?, ?)
        ON CONFLICT(sender_id) DO UPDATE SET
          display_name = COALESCE(excluded.display_name, senders.display_name),
          is_user = MAX(senders.is_user, excluded.is_user)`
      )
      .run(event.sender.senderId, event.sender.displayName ?? null, event.sender.isUser === true ? 1 : 0);
  }

  private projectMessage(event: InternalMessageEvent): void {
    if (!event.message) {
      return;
    }

    if (event.eventType === "message.created") {
      this.upsertCreatedMessage(event);
      return;
    }

    if (event.eventType === "message.edited") {
      this.applyEditedMessage(event);
      return;
    }

    if (event.eventType === "message.deleted") {
      this.applyDeletedMessage(event);
    }
  }

  private upsertCreatedMessage(event: InternalMessageEvent): void {
    const message = event.message;
    if (!message) {
      return;
    }

    this.db
      .prepare(
        `INSERT INTO messages (
          message_id,
          chat_id,
          chat_kind,
          chat_display_name,
          sender_id,
          sender_display_name,
          text,
          media_kind,
          occurred_at,
          received_at,
          updated_at,
          deleted_at,
          is_private_excluded,
          source_event_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
        ON CONFLICT(message_id) DO UPDATE SET
          chat_id = excluded.chat_id,
          chat_kind = excluded.chat_kind,
          chat_display_name = excluded.chat_display_name,
          sender_id = excluded.sender_id,
          sender_display_name = excluded.sender_display_name,
          text = excluded.text,
          media_kind = excluded.media_kind,
          occurred_at = excluded.occurred_at,
          received_at = excluded.received_at,
          updated_at = excluded.updated_at,
          deleted_at = NULL,
          is_private_excluded = excluded.is_private_excluded,
          source_event_id = excluded.source_event_id`
      )
      .run(
        message.messageId,
        event.chat.chatId,
        event.chat.kind,
        event.chat.displayName ?? null,
        event.sender?.senderId ?? null,
        event.sender?.displayName ?? null,
        message.text ?? null,
        message.mediaKind ?? "unknown",
        event.occurredAt,
        event.receivedAt,
        event.occurredAt,
        event.chat.isPrivateExcluded === true ? 1 : 0,
        event.eventId
      );

    this.refreshSearchIndex(message.messageId);
  }

  private applyEditedMessage(event: InternalMessageEvent): void {
    const message = event.message;
    const targetMessageId = message?.editedMessageId;

    if (!message || !targetMessageId) {
      return;
    }

    this.db
      .prepare(
        `UPDATE messages
        SET
          text = COALESCE(?, text),
          media_kind = COALESCE(?, media_kind),
          updated_at = ?,
          source_event_id = ?
        WHERE message_id = ?`
      )
      .run(message.text ?? null, message.mediaKind ?? null, event.occurredAt, event.eventId, targetMessageId);

    this.refreshSearchIndex(targetMessageId);
  }

  private applyDeletedMessage(event: InternalMessageEvent): void {
    const targetMessageId = event.message?.deletedMessageId ?? event.message?.messageId;

    if (!targetMessageId) {
      return;
    }

    this.db
      .prepare(
        `UPDATE messages
        SET deleted_at = ?, updated_at = ?, source_event_id = ?
        WHERE message_id = ?`
      )
      .run(event.occurredAt, event.occurredAt, event.eventId, targetMessageId);

    this.removeFromSearchIndex(targetMessageId);
  }

  private refreshSearchIndex(messageId: string): void {
    this.removeFromSearchIndex(messageId);
    const message = this.getMessage(messageId);

    if (!message || message.deletedAt || message.isPrivateExcluded || !message.text) {
      return;
    }

    this.db
      .prepare(
        `INSERT INTO search_index (message_id, text, chat_id, sender_id, occurred_at)
        VALUES (?, ?, ?, ?, ?)`
      )
      .run(message.messageId, message.text, message.chatId, message.senderId ?? null, message.occurredAt);
  }

  private removeFromSearchIndex(messageId: string): void {
    this.db.prepare("DELETE FROM search_index WHERE message_id = ?").run(messageId);
  }
}

function getCount(db: DatabaseSync, sql: string): number {
  const row = db.prepare(sql).get();
  return Number(row?.count ?? 0);
}

function rowToStoredMessage(row: Record<string, unknown>): StoredMessage {
  return {
    messageId: String(row.message_id),
    chatId: String(row.chat_id),
    chatKind: row.chat_kind as ChatKind,
    chatDisplayName: optionalString(row.chat_display_name),
    senderId: optionalString(row.sender_id),
    senderDisplayName: optionalString(row.sender_display_name),
    text: optionalString(row.text),
    mediaKind: optionalString(row.media_kind),
    occurredAt: String(row.occurred_at),
    receivedAt: String(row.received_at),
    updatedAt: String(row.updated_at),
    deletedAt: optionalString(row.deleted_at),
    isPrivateExcluded: Number(row.is_private_excluded) === 1,
    sourceEventId: String(row.source_event_id)
  };
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function toFtsQuery(query: string): string {
  const terms = query
    .trim()
    .split(/\s+/)
    .map((term) => term.replace(/"/g, ""))
    .filter((term) => term.length > 0);

  return terms.map((term) => `"${term}"`).join(" ");
}

