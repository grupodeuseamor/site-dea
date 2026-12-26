import type { stdSerializers } from "pino";

type SerializedRequest = ReturnType<typeof stdSerializers.req>;

/**
 * Remove query string e objeto `query` dos logs HTTP para que parâmetros
 * sensíveis (ex.: `code`, `state` do fluxo OAuth) nunca sejam gravados.
 */
export function serializeRequestForLog(serialized: SerializedRequest): SerializedRequest {
  const queryIndex = serialized.url.indexOf("?");
  serialized.url = queryIndex === -1 ? serialized.url : serialized.url.slice(0, queryIndex);
  delete (serialized as Partial<SerializedRequest>).query;
  return serialized;
}
