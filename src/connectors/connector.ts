export type ConnectorEvent = unknown;

export type ReplayOptions = {
  seed?: number;
  shuffle?: boolean;
  includeReconnectReplay?: boolean;
  reconnectReplayCount?: number;
};

export type Connector = {
  name: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  subscribe(handler: (event: ConnectorEvent) => Promise<void> | void): Promise<void>;
  replay(options?: ReplayOptions): AsyncIterable<ConnectorEvent>;
};

