import {
  courseEnrollmentRequestSchema,
  courseListQuerySchema
} from "@mbc/api-contracts";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../shared/http/api-response.js";
import { parseRequest } from "../../shared/http/request_validation.js";
import type { MemberAuthService } from "../members/auth/member-auth.service.js";
import {
  optionalMember,
  requireMember
} from "../members/auth/member-auth.middleware.js";
import type { CourseService } from "./course.service.js";

/**
 * An enrollment is audited by CourseService in its transaction, not here.
 */
export async function registerCourseRoutes(
  app: FastifyInstance,
  service: CourseService,
  memberAuthService: MemberAuthService
) {
  const optionalMemberPreHandler = optionalMember(memberAuthService);
  const memberPreHandler = requireMember(memberAuthService);

  app.get(
    "/v1/courses",
    { preHandler: optionalMemberPreHandler },
    async (request) => {
      const query = parseRequest(courseListQuerySchema, request.query);
      const page = await service.listVisible(
        query,
        request.member?.id ?? null
      );
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.get(
    "/v1/courses/:courseId",
    { preHandler: optionalMemberPreHandler },
    async (request) => {
      const params = parseRequest(courseParamsSchema, request.params);
      return ok(
        await service.getVisibleById(params.courseId, request.member?.id ?? null)
      );
    }
  );

  app.get(
    "/v1/me/courses",
    { preHandler: memberPreHandler },
    async (request) => ok({ items: await service.listMine(request.member!.id) })
  );

  app.post(
    "/v1/courses/:courseId/enrollments",
    { preHandler: memberPreHandler },
    async (request) => {
      const params = parseRequest(courseParamsSchema, request.params);
      const body = parseRequest(
        courseEnrollmentRequestSchema,
        request.body ?? {}
      );
      const attempt = await service.enroll(
        params.courseId,
        request.member!,
        body
      );
      return ok(attempt.enrollment);
    }
  );
}

const courseParamsSchema = z.object({
  courseId: z.string()
});
