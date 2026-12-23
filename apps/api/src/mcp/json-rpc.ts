/** A JSON-RPC error answered outside the SDK. Its id is null: no single request id applies. */
export const rpcError = (code: number, message: string) => ({
  jsonrpc: '2.0',
  error: { code, message },
  id: null,
});
