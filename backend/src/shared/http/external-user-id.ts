import type { FastifyRequest } from "fastify";

const externalUserIdPattern = /^ext_[A-Za-z0-9_-]{8,128}$/;

export function externalUserIdFromRequest(request: FastifyRequest) {
  const raw = request.headers["x-external-user-id"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const clean = value?.trim();
  if (!clean || !externalUserIdPattern.test(clean)) {
    return null;
  }
  return clean;
}
