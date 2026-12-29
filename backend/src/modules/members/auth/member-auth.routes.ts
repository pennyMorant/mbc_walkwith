import {
  memberAccountDeletionConfirmRequestSchema,
  memberAccountDeletionRequestSchema,
  memberAuthLoginRequestSchema,
  memberFirebaseAuthRequestSchema,
  memberAuthRegisterRequestSchema,
  memberAuthVerifyCodeRequestSchema,
  memberPasswordResetConfirmRequestSchema,
  memberPasswordResetRequestSchema,
  memberSelfUpdateRequestSchema
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import { memberNotFound } from "../member-errors.js";
import type { MemberService } from "../member.service.js";
import type { MemberAuthService } from "./member-auth.service.js";
import { requireMember } from "./member-auth.middleware.js";
import {
  enforceMemberAuthRateLimit,
  refuseMemberAuthRateLimit,
  type MemberAuthRateLimitAction,
  type MemberAuthRateLimitCheck,
  type MemberAuthRateLimiter
} from "./member_auth_rate_limiter.js";

export async function registerMemberAuthRoutes(
  app: FastifyInstance,
  authService: MemberAuthService,
  memberService: MemberService,
  rateLimiter: MemberAuthRateLimiter
) {
  const memberPreHandler = requireMember(authService);

  // Before the body is read; the account limit follows once its email is.
  async function checkIp(
    request: FastifyRequest,
    reply: FastifyReply,
    action: MemberAuthRateLimitAction
  ) {
    const check = await rateLimiter.checkIp(action, request.ip ?? "unknown");
    enforceMemberAuthRateLimit(reply, action, check);
    return check;
  }

  // An unknown code challenge belongs to no account: only its address counts.
  async function limitAccount(
    reply: FastifyReply,
    action: MemberAuthRateLimitAction,
    ipCheck: MemberAuthRateLimitCheck,
    email: string | null
  ) {
    if (email !== null) {
      const check = await rateLimiter.checkAccount(action, email);
      enforceMemberAuthRateLimit(reply, action, ipCheck, check);
    }
  }

  app.get("/v1/member/auth/registration-settings", async () => {
    return ok(await authService.getRegistrationSettings());
  });

  app.post("/v1/member/auth/register", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "register");
    const body = parseRequest(memberAuthRegisterRequestSchema, request.body);
    await limitAccount(reply, "register", ipCheck, body.email);
    const result = await authService.register(body, tokenContext(request));
    if (result.status === "limited") {
      return refuseMemberAuthRateLimit(reply, "register", {
        dimension: "account",
        decision: result.decision
      });
    }
    return ok(result);
  });

  app.post("/v1/member/auth/login", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "login");
    const body = parseRequest(memberAuthLoginRequestSchema, request.body);
    await limitAccount(reply, "login", ipCheck, body.email);
    const session = await authService.login(body, tokenContext(request));
    await rateLimiter.resetAccount("login", body.email);
    return ok(session);
  });

  app.post("/v1/member/auth/firebase", async (request, reply) => {
    await checkIp(request, reply, "firebase");
    const body = parseRequest(memberFirebaseAuthRequestSchema, request.body);
    return ok(await authService.signInWithFirebase(body, tokenContext(request)));
  });

  app.post("/v1/member/auth/password-reset/request", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "password_reset_request");
    const body = parseRequest(memberPasswordResetRequestSchema, request.body);
    await limitAccount(reply, "password_reset_request", ipCheck, body.email);
    const result = await authService.requestPasswordReset(body);
    if (result.status === "limited") {
      return refuseMemberAuthRateLimit(reply, "password_reset_request", {
        dimension: "account",
        decision: result.decision
      });
    }
    return ok(result.response);
  });

  app.post("/v1/member/auth/password-reset/confirm", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "password_reset_confirm");
    const body = parseRequest(
      memberPasswordResetConfirmRequestSchema,
      request.body
    );
    await limitAccount(
      reply,
      "password_reset_confirm",
      ipCheck,
      await authService.challengeEmail(body.challengeId)
    );
    return ok(await authService.confirmPasswordReset(body));
  });

  app.post("/v1/member/auth/verify-code", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "verify_code");
    const body = parseRequest(memberAuthVerifyCodeRequestSchema, request.body);
    await limitAccount(
      reply,
      "verify_code",
      ipCheck,
      await authService.challengeEmail(body.challengeId)
    );
    return ok(await authService.verifyCode(body, tokenContext(request)));
  });

  app.delete(
    "/v1/member/account",
    { preHandler: memberPreHandler },
    async (request) =>
      ok(await authService.accountDeletion.deleteOwn(request.member!.id))
  );

  app.post("/v1/public/account-deletion/request", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "account_deletion_request");
    const body = parseRequest(memberAccountDeletionRequestSchema, request.body);
    await limitAccount(reply, "account_deletion_request", ipCheck, body.email);
    const result = await authService.accountDeletion.request(body);
    if (result.status === "limited") {
      return refuseMemberAuthRateLimit(reply, "account_deletion_request", {
        dimension: "account",
        decision: result.decision
      });
    }
    return ok(result.response);
  });

  app.post("/v1/public/account-deletion/confirm", async (request, reply) => {
    const ipCheck = await checkIp(request, reply, "account_deletion_confirm");
    const body = parseRequest(
      memberAccountDeletionConfirmRequestSchema,
      request.body
    );
    await limitAccount(
      reply,
      "account_deletion_confirm",
      ipCheck,
      await authService.challengeEmail(body.challengeId)
    );
    return ok(await authService.accountDeletion.confirm(body));
  });

  app.get(
    "/v1/member/auth/me",
    { preHandler: memberPreHandler },
    async (request) => ok({ member: request.member! })
  );

  app.patch(
    "/v1/member/profile",
    { preHandler: memberPreHandler },
    async (request) => {
      const body = parseRequest(
        memberSelfUpdateRequestSchema,
        request.body ?? {}
      );
      // The service audits the update in its transaction.
      const memberId = request.member!.id;
      const member = await memberService.updateSelf(memberId, body);
      if (!member) {
        throw memberNotFound(memberId);
      }
      return ok({ member });
    }
  );

  app.post(
    "/v1/member/auth/logout",
    { preHandler: memberPreHandler },
    async (request) => {
      await authService.logout(request.memberAccessToken!.tokenId);
      return ok({ accepted: true });
    }
  );
}

function tokenContext(request: FastifyRequest) {
  return {
    ipAddress: request.ip ?? null,
    userAgent:
      typeof request.headers["user-agent"] === "string"
        ? request.headers["user-agent"]
        : null
  };
}
