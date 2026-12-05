export type Side = "buy" | "sell";

export interface Level {
  price: number;
  size: number;
}

export interface Book {
  bids: Level[];
  asks: Level[];
}

export interface Tick {
  timestamp: number;
  books: Record<string, Book>;
}

export interface Order {
  symbol: string;
  side: Side;
  qty: number;
  /** Limit in cents. Missing means take every displayed level. */
  price?: number;
}

export interface Fill {
  timestamp: number;
  symbol: string;
  side: Side;
  qty: number;
  price: number;
}

export interface RestingOrder {
  id: number;
  symbol: string;
  side: Side;
  qty: number;
  price: number;
  placedAt: number;
}

export interface SimState {
  cash: number;
  positions: Record<string, number>;
  resting: RestingOrder[];
  fills: Fill[];
  nextId: number;
}
