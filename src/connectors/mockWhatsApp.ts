import type { Connector, ConnectorEvent, ReplayOptions } from "./connector";
import type { ScenarioFixture } from "../fixtures/scenario";

export class MockWhatsAppConnector implements Connector {
  public readonly name = "mock-whatsapp";
  private connected = false;
  private handler?: (event: ConnectorEvent) => Promise<void> | void;

  public constructor(private readonly scenario: ScenarioFixture) {}

  public async connect(): Promise<void> {
    this.connected = true;
  }

  public async disconnect(): Promise<void> {
    this.connected = false;
  }

  public async subscribe(handler: (event: ConnectorEvent) => Promise<void> | void): Promise<void> {
    this.handler = handler;
  }

  public async emitAll(options: ReplayOptions = {}): Promise<void> {
    if (!this.connected) {
      throw new Error("mock connector must be connected before emitAll");
    }

    if (!this.handler) {
      throw new Error("mock connector must have a subscriber before emitAll");
    }

    for await (const event of this.replay(options)) {
      await this.handler(event);
    }
  }

  public async *replay(options: ReplayOptions = {}): AsyncIterable<ConnectorEvent> {
    let events = this.scenario.events.map(cloneEvent);

    if (options.shuffle) {
      events = shuffleDeterministically(events, options.seed ?? this.scenario.seed);
    }

    if (options.includeReconnectReplay) {
      const replayCount = options.reconnectReplayCount ?? 2;
      events = events.concat(events.slice(0, replayCount).map(cloneEvent));
    }

    for (const event of events) {
      yield cloneEvent(event);
    }
  }
}

function cloneEvent<T>(event: T): T {
  return JSON.parse(JSON.stringify(event)) as T;
}

function shuffleDeterministically<T>(input: T[], seed: number): T[] {
  const items = [...input];
  const random = seededRandom(seed);

  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }

  return items;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

