import { DatabaseSync } from "node:sqlite";
import type { ChatKind, InternalMessageEvent } from "../events/schema";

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
  threadId?: string;
  occurredAfter?: string;
  occurredBefore?: string;
  limit?: number;
};

export type StoredThread = {
  threadId: string;
  title: string;
  status: "active" | "resolved";
  createdAt: string;
  lastActivityAt: string;
  confidence: number;
  rationale: string[];
  sourceMessageId: string;
  activeMessageCount: number;
};

export type ThreadAssignment = {
  threadId: string;
  messageId: string;
  assignmentReasons: string[];
  confidence: number;
  assignedAt: string;
  isActive: boolean;
};

export type ScoreTargetType = "message" | "thread";

export type StoredScore = {
  targetType: ScoreTargetType;
  targetId: string;
  importance: number;
  urgency: number;
  attention: number;
  confidence: number;
  reasons: string[];
  scoredAt: string;
};

export type AttentionQueueOptions = {
  threshold?: number;
  targetType?: ScoreTargetType;
  limit?: number;
};

export type StoreCounts = {
  events: number;
  messages: number;
  activeVisibleMessages: number;
  searchIndexedMessages: number;
  threads: number;
  activeThreads: number;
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

      CREATE TABLE IF NOT EXISTS threads (
        thread_id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_activity_at TEXT NOT NULL,
        confidence REAL NOT NULL,
        rationale_json TEXT NOT NULL,
        source_message_id TEXT NOT NULL,
        active_message_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS thread_messages (
        thread_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        assignment_reason_json TEXT NOT NULL,
        confidence REAL NOT NULL,
        assigned_at TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (thread_id, message_id)
      );

      CREATE TABLE IF NOT EXISTS scores (
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        importance REAL NOT NULL,
        urgency REAL NOT NULL,
        attention REAL NOT NULL,
        confidence REAL NOT NULL,
        reason_json TEXT NOT NULL,
        scored_at TEXT NOT NULL,
        PRIMARY KEY (target_type, target_id)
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
      searchIndexedMessages: getCount(this.db, "SELECT COUNT(*) AS count FROM search_index"),
      threads: getCount(this.db, "SELECT COUNT(*) AS count FROM threads"),
      activeThreads: getCount(this.db, "SELECT COUNT(*) AS count FROM threads WHERE status = 'active'")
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

  public getThread(threadId: string): StoredThread | undefined {
    const row = this.db
      .prepare(
        `SELECT
          thread_id,
          title,
          status,
          created_at,
          last_activity_at,
          confidence,
          rationale_json,
          source_message_id,
          active_message_count
        FROM threads
        WHERE thread_id = ?`
      )
      .get(threadId);

    return row ? rowToStoredThread(row) : undefined;
  }

  public listThreads(activeOnly = false): StoredThread[] {
    const where = activeOnly ? "WHERE status = 'active'" : "";

    return this.db
      .prepare(
        `SELECT
          thread_id,
          title,
          status,
          created_at,
          last_activity_at,
          confidence,
          rationale_json,
          source_message_id,
          active_message_count
        FROM threads
        ${where}
        ORDER BY last_activity_at ASC, thread_id ASC`
      )
      .all()
      .map(rowToStoredThread);
  }

  public listThreadAssignments(activeOnly = false): ThreadAssignment[] {
    const where = activeOnly ? "WHERE is_active = 1" : "";

    return this.db
      .prepare(
        `SELECT
          thread_id,
          message_id,
          assignment_reason_json,
          confidence,
          assigned_at,
          is_active
        FROM thread_messages
        ${where}
        ORDER BY message_id ASC, thread_id ASC`
      )
      .all()
      .map(rowToThreadAssignment);
  }

  public getThreadAssignment(messageId: string): ThreadAssignment | undefined {
    const row = this.db
      .prepare(
        `SELECT
          thread_id,
          message_id,
          assignment_reason_json,
          confidence,
          assigned_at,
          is_active
        FROM thread_messages
        WHERE message_id = ?
        ORDER BY is_active DESC
        LIMIT 1`
      )
      .get(messageId);

    return row ? rowToThreadAssignment(row) : undefined;
  }

  public getThreadMessageIds(threadId: string, activeOnly = true): string[] {
    const activeClause = activeOnly ? "AND tm.is_active = 1 AND m.deleted_at IS NULL" : "";

    return this.db
      .prepare(
        `SELECT tm.message_id
        FROM thread_messages tm
        JOIN messages m ON m.message_id = tm.message_id
        WHERE tm.thread_id = ? ${activeClause}
        ORDER BY m.occurred_at ASC, tm.message_id ASC`
      )
      .all(threadId)
      .map((row) => String(row.message_id));
  }

  public replaceScores(scores: StoredScore[]): void {
    this.db.exec("DELETE FROM scores");

    const statement = this.db.prepare(
      `INSERT INTO scores (
        target_type,
        target_id,
        importance,
        urgency,
        attention,
        confidence,
        reason_json,
        scored_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const score of scores) {
      statement.run(
        score.targetType,
        score.targetId,
        score.importance,
        score.urgency,
        score.attention,
        score.confidence,
        JSON.stringify(score.reasons),
        score.scoredAt
      );
    }
  }

  public listScores(targetType?: ScoreTargetType): StoredScore[] {
    const where = targetType ? "WHERE target_type = ?" : "";
    const params = targetType ? [targetType] : [];

    return this.db
      .prepare(
        `SELECT
          target_type,
          target_id,
          importance,
          urgency,
          attention,
          confidence,
          reason_json,
          scored_at
        FROM scores
        ${where}
        ORDER BY target_type ASC, target_id ASC`
      )
      .all(...params)
      .map(rowToStoredScore);
  }

  public getScore(targetType: ScoreTargetType, targetId: string): StoredScore | undefined {
    const row = this.db
      .prepare(
        `SELECT
          target_type,
          target_id,
          importance,
          urgency,
          attention,
          confidence,
          reason_json,
          scored_at
        FROM scores
        WHERE target_type = ? AND target_id = ?`
      )
      .get(targetType, targetId);

    return row ? rowToStoredScore(row) : undefined;
  }

  public getAttentionQueue(options: AttentionQueueOptions = {}): StoredScore[] {
    const threshold = options.threshold ?? 0.5;
    const targetType = options.targetType ?? "thread";
    const limit = options.limit ?? 20;

    return this.db
      .prepare(
        `SELECT
          target_type,
          target_id,
          importance,
          urgency,
          attention,
          confidence,
          reason_json,
          scored_at
        FROM scores
        WHERE target_type = ? AND attention >= ?
        ORDER BY attention DESC, urgency DESC, importance DESC, target_id ASC
        LIMIT ?`
      )
      .all(targetType, threshold, limit)
      .map(rowToStoredScore);
  }

  public searchMessages(filters: SearchFilters = {}): StoredMessage[] {
    const limit = filters.limit ?? 50;
    const params: unknown[] = [];
    const where: string[] = ["m.deleted_at IS NULL", "m.is_private_excluded = 0"];
    const hasTextQuery = typeof filters.query === "string" && filters.query.trim().length > 0;
    const joins: string[] = [];

    if (hasTextQuery) {
      joins.push("JOIN search_index s ON s.message_id = m.message_id");
    }

    if (filters.threadId) {
      joins.push("JOIN thread_messages tm ON tm.message_id = m.message_id AND tm.is_active = 1");
      where.push("tm.thread_id = ?");
      params.push(filters.threadId);
    }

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
        FROM messages m ${joins.join(" ")}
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
      this.assignThreadForCreatedMessage(event);
      return;
    }

    if (event.eventType === "message.edited") {
      this.applyEditedMessage(event);
      const targetMessageId = event.message.editedMessageId;
      if (targetMessageId) {
        this.recomputeThreadForMessage(targetMessageId);
      }
      return;
    }

    if (event.eventType === "message.deleted") {
      this.applyDeletedMessage(event);
      const targetMessageId = event.message.deletedMessageId ?? event.message.messageId;
      if (targetMessageId) {
        this.deactivateMessageThreadAssignment(targetMessageId);
      }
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

  private assignThreadForCreatedMessage(event: InternalMessageEvent): void {
    const messageId = event.message?.messageId;
    if (!messageId) {
      return;
    }

    const message = this.getMessage(messageId);
    if (!message || message.deletedAt || message.isPrivateExcluded) {
      return;
    }

    const quotedThreadId = event.message?.quotedMessageId
      ? this.getThreadAssignment(event.message.quotedMessageId)?.threadId
      : undefined;

    if (quotedThreadId) {
      this.assignMessageToThread({
        threadId: quotedThreadId,
        message,
        reasons: ["quoted_message"],
        confidence: 0.95,
        assignedAt: event.receivedAt
      });
      return;
    }

    const candidate = this.findBestThreadCandidate(message);
    if (candidate) {
      this.assignMessageToThread({
        threadId: candidate.threadId,
        message,
        reasons: candidate.reasons,
        confidence: candidate.confidence,
        assignedAt: event.receivedAt
      });
      return;
    }

    const threadId = `thread-${message.messageId}`;
    this.assignMessageToThread({
      threadId,
      message,
      reasons: ["new_thread"],
      confidence: 0.6,
      assignedAt: event.receivedAt
    });
  }

  private assignMessageToThread(input: {
    threadId: string;
    message: StoredMessage;
    reasons: string[];
    confidence: number;
    assignedAt: string;
  }): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO threads (
          thread_id,
          title,
          status,
          created_at,
          last_activity_at,
          confidence,
          rationale_json,
          source_message_id,
          active_message_count
        ) VALUES (?, ?, 'active', ?, ?, ?, ?, ?, 0)`
      )
      .run(
        input.threadId,
        titleFromMessage(input.message),
        input.message.occurredAt,
        input.message.occurredAt,
        input.confidence,
        JSON.stringify(input.reasons),
        input.message.messageId
      );

    this.db
      .prepare(
        `INSERT INTO thread_messages (
          thread_id,
          message_id,
          assignment_reason_json,
          confidence,
          assigned_at,
          is_active
        ) VALUES (?, ?, ?, ?, ?, 1)
        ON CONFLICT(thread_id, message_id) DO UPDATE SET
          assignment_reason_json = excluded.assignment_reason_json,
          confidence = excluded.confidence,
          assigned_at = excluded.assigned_at,
          is_active = 1`
      )
      .run(
        input.threadId,
        input.message.messageId,
        JSON.stringify(input.reasons),
        input.confidence,
        input.assignedAt
      );

    this.recomputeThread(input.threadId);
  }

  private findBestThreadCandidate(message: StoredMessage):
    | { threadId: string; reasons: string[]; confidence: number; distanceMinutes: number }
    | undefined {
    const rows = this.db
      .prepare(
        `SELECT
          m.message_id,
          m.chat_id,
          m.chat_kind,
          m.sender_id,
          m.text,
          m.occurred_at,
          tm.thread_id
        FROM messages m
        JOIN thread_messages tm ON tm.message_id = m.message_id AND tm.is_active = 1
        JOIN threads t ON t.thread_id = tm.thread_id AND t.status = 'active'
        WHERE
          m.message_id <> ?
          AND m.chat_id = ?
          AND m.deleted_at IS NULL
          AND m.is_private_excluded = 0`
      )
      .all(message.messageId, message.chatId);

    const candidates = rows
      .map((row) => {
        const distanceMinutes = Math.abs(
          Date.parse(message.occurredAt) - Date.parse(String(row.occurred_at))
        ) / 60000;
        const overlap = keywordOverlap(message.text, optionalString(row.text));
        const senderId = optionalString(row.sender_id);
        const chatKind = String(row.chat_kind) as ChatKind;

        if (chatKind === "direct" && senderId && senderId === message.senderId && distanceMinutes <= 45) {
          return {
            threadId: String(row.thread_id),
            reasons: ["same_chat_temporal", "sender_continuity"],
            confidence: 0.82,
            distanceMinutes
          };
        }

        if (distanceMinutes <= 90 && overlap >= 2) {
          return {
            threadId: String(row.thread_id),
            reasons: ["same_chat_temporal", "keyword_overlap"],
            confidence: 0.78,
            distanceMinutes
          };
        }

        return undefined;
      })
      .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== undefined)
      .sort((a, b) => b.confidence - a.confidence || a.distanceMinutes - b.distanceMinutes || a.threadId.localeCompare(b.threadId));

    return candidates[0];
  }

  private recomputeThreadForMessage(messageId: string): void {
    const assignment = this.getThreadAssignment(messageId);
    if (assignment) {
      this.recomputeThread(assignment.threadId);
    }
  }

  private deactivateMessageThreadAssignment(messageId: string): void {
    const assignment = this.getThreadAssignment(messageId);
    if (!assignment) {
      return;
    }

    this.db.prepare("UPDATE thread_messages SET is_active = 0 WHERE message_id = ?").run(messageId);
    this.recomputeThread(assignment.threadId);
  }

  private recomputeThread(threadId: string): void {
    const rows = this.db
      .prepare(
        `SELECT
          m.message_id,
          m.text,
          m.occurred_at,
          tm.assignment_reason_json,
          tm.confidence
        FROM thread_messages tm
        JOIN messages m ON m.message_id = tm.message_id
        WHERE
          tm.thread_id = ?
          AND tm.is_active = 1
          AND m.deleted_at IS NULL
          AND m.is_private_excluded = 0
        ORDER BY m.occurred_at ASC, m.message_id ASC`
      )
      .all(threadId);

    if (rows.length === 0) {
      this.db
        .prepare(
          `UPDATE threads
          SET status = 'resolved', active_message_count = 0
          WHERE thread_id = ?`
        )
        .run(threadId);
      return;
    }

    const first = rows[0];
    const last = rows[rows.length - 1];
    const reasons = unique(
      rows.flatMap((row) => parseStringArray(optionalString(row.assignment_reason_json)))
    );
    const confidence =
      rows.reduce((total, row) => total + Number(row.confidence), 0) / Math.max(rows.length, 1);
    const titleRow =
      rows.find((row) => parseStringArray(optionalString(row.assignment_reason_json)).includes("new_thread")) ?? first;

    this.db
      .prepare(
        `UPDATE threads
        SET
          title = ?,
          status = 'active',
          created_at = ?,
          last_activity_at = ?,
          confidence = ?,
          rationale_json = ?,
          source_message_id = ?,
          active_message_count = ?
        WHERE thread_id = ?`
      )
      .run(
        titleFromText(optionalString(titleRow.text), String(titleRow.message_id)),
        String(first.occurred_at),
        String(last.occurred_at),
        Number(confidence.toFixed(3)),
        JSON.stringify(reasons),
        String(titleRow.message_id),
        rows.length,
        threadId
      );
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

function rowToStoredThread(row: Record<string, unknown>): StoredThread {
  return {
    threadId: String(row.thread_id),
    title: String(row.title),
    status: row.status === "resolved" ? "resolved" : "active",
    createdAt: String(row.created_at),
    lastActivityAt: String(row.last_activity_at),
    confidence: Number(row.confidence),
    rationale: parseStringArray(optionalString(row.rationale_json)),
    sourceMessageId: String(row.source_message_id),
    activeMessageCount: Number(row.active_message_count)
  };
}

function rowToThreadAssignment(row: Record<string, unknown>): ThreadAssignment {
  return {
    threadId: String(row.thread_id),
    messageId: String(row.message_id),
    assignmentReasons: parseStringArray(optionalString(row.assignment_reason_json)),
    confidence: Number(row.confidence),
    assignedAt: String(row.assigned_at),
    isActive: Number(row.is_active) === 1
  };
}

function rowToStoredScore(row: Record<string, unknown>): StoredScore {
  return {
    targetType: row.target_type === "thread" ? "thread" : "message",
    targetId: String(row.target_id),
    importance: Number(row.importance),
    urgency: Number(row.urgency),
    attention: Number(row.attention),
    confidence: Number(row.confidence),
    reasons: parseStringArray(optionalString(row.reason_json)),
    scoredAt: String(row.scored_at)
  };
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function parseStringArray(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function toFtsQuery(query: string): string {
  const terms = query
    .trim()
    .split(/\s+/)
    .map((term) => term.replace(/"/g, ""))
    .filter((term) => term.length > 0);

  return terms.map((term) => `"${term}"`).join(" ");
}

function titleFromMessage(message: StoredMessage): string {
  return titleFromText(message.text, message.messageId);
}

function titleFromText(text: string | undefined, fallback: string): string {
  const compact = (text ?? fallback).replace(/\s+/g, " ").trim();
  return compact.length <= 64 ? compact : `${compact.slice(0, 61)}...`;
}

function keywordOverlap(left: string | undefined, right: string | undefined): number {
  const leftTokens = keywordSet(left);
  const rightTokens = keywordSet(right);
  let overlap = 0;

  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      overlap += 1;
    }
  }

  return overlap;
}

function keywordSet(text: string | undefined): Set<string> {
  const stopWords = new Set([
    "about",
    "after",
    "again",
    "also",
    "bring",
    "from",
    "have",
    "next",
    "someone",
    "that",
    "they",
    "this",
    "today",
    "with",
    "your"
  ]);
  const tokens = (text ?? "").toLowerCase().match(/[a-z0-9:]+/g) ?? [];
  return new Set(tokens.filter((token) => token.length > 3 && !stopWords.has(token)));
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values)).sort();
}
