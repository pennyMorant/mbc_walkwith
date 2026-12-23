import type { FastifyLoggerOptions, FastifyRequest } from "fastify";

export type LogStream = NonNullable<FastifyLoggerOptions["stream"]>;

// Request log lines carry the method and the path, never the query string:
// queries hold search text such as member names and emails
// (`/v1/admin/members?query=`, `/v1/admin/search?query=`) and filters. Fastify
// binds the request id to every line as `reqId`, and the completed line
// carries the status code and latency. Headers, and with them tokens, are not
// logged.
export function appLoggerOptions(
  nodeEnv: string,
  stream?: LogStream
): false | FastifyLoggerOptions {
  if (nodeEnv === "test" && !stream) {
    return false;
  }
  return {
    ...(stream ? { stream } : {}),
    serializers: {
      req: (request: FastifyRequest) => ({
        method: request.method,
        url: pathWithoutQuery(request.url)
      })
    }
  };
}

export function pathWithoutQuery(url: string) {
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}
