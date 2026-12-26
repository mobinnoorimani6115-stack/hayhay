/** Opaque, server-internal transaction capability; it never crosses a DTO boundary. */
export interface TransactionContext {
  readonly contextId: symbol;
}
