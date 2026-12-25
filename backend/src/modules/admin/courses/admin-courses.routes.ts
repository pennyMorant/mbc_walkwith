import {
  courseEnrollmentListQuerySchema,
  courseEnrollmentUpdateRequestSchema,
  courseLessonUpdateRequestSchema,
  courseLessonUpsertRequestSchema,
  courseListQuerySchema,
  courseUpdateRequestSchema,
  courseUpsertRequestSchema,
  type AdminPermission
} from "@mbc/api-contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";

import { listMeta, ok } from "../../../shared/http/api-response.js";
import { parseRequest } from "../../../shared/http/request_validation.js";
import type { CourseService } from "../../courses/course.service.js";

type AdminPreHandler = (
  request: FastifyRequest,
  reply: FastifyReply
) => Promise<void>;

type PermissionPreHandler = (permission: AdminPermission) => AdminPreHandler;

// Every change is audited by the service in the change's transaction.
export async function registerAdminCourseRoutes(
  app: FastifyInstance,
  service: CourseService,
  permissionPreHandler: PermissionPreHandler
) {
  app.get(
    "/v1/admin/courses",
    { preHandler: permissionPreHandler("courses:read") },
    async (request) => {
      const query = parseRequest(courseListQuerySchema, request.query);
      const page = await service.list(query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.post(
    "/v1/admin/courses",
    { preHandler: permissionPreHandler("courses:manage") },
    async (request) => {
      const body = parseRequest(courseUpsertRequestSchema, request.body);
      const course = await service.create(
        body,
        request.adminUser?.id ?? null
      );
      return ok(course);
    }
  );

  app.patch(
    "/v1/admin/courses/:courseId",
    { preHandler: permissionPreHandler("courses:manage") },
    async (request) => {
      const params = parseRequest(courseParamsSchema, request.params);
      const body = parseRequest(courseUpdateRequestSchema, request.body);
      const course = await service.update(
        params.courseId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(course);
    }
  );

  app.get(
    "/v1/admin/courses/:courseId/lessons",
    { preHandler: permissionPreHandler("courses:read") },
    async (request) => {
      const params = parseRequest(courseParamsSchema, request.params);
      return ok({ items: await service.listLessons(params.courseId) });
    }
  );

  app.post(
    "/v1/admin/courses/:courseId/lessons",
    { preHandler: permissionPreHandler("courses:manage") },
    async (request) => {
      const params = parseRequest(courseParamsSchema, request.params);
      const body = parseRequest(courseLessonUpsertRequestSchema, request.body);
      const lesson = await service.createLesson(
        params.courseId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(lesson);
    }
  );

  app.patch(
    "/v1/admin/courses/:courseId/lessons/:lessonId",
    { preHandler: permissionPreHandler("courses:manage") },
    async (request) => {
      const params = parseRequest(lessonParamsSchema, request.params);
      const body = parseRequest(courseLessonUpdateRequestSchema, request.body);
      const lesson = await service.updateLesson(
        params.courseId,
        params.lessonId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(lesson);
    }
  );

  app.get(
    "/v1/admin/courses/:courseId/enrollments",
    { preHandler: permissionPreHandler("courses:read") },
    async (request) => {
      const params = parseRequest(courseParamsSchema, request.params);
      const query = parseRequest(
        courseEnrollmentListQuerySchema,
        request.query
      );
      const page = await service.listEnrollments(params.courseId, query);
      return ok(page, listMeta(query.limit, page.nextCursor));
    }
  );

  app.patch(
    "/v1/admin/courses/:courseId/enrollments/:enrollmentId",
    { preHandler: permissionPreHandler("courses:manage") },
    async (request) => {
      const params = parseRequest(enrollmentParamsSchema, request.params);
      const body = parseRequest(
        courseEnrollmentUpdateRequestSchema,
        request.body ?? {}
      );
      const enrollment = await service.updateEnrollment(
        params.courseId,
        params.enrollmentId,
        body,
        request.adminUser?.id ?? null
      );
      return ok(enrollment);
    }
  );
}

const courseParamsSchema = z.object({
  courseId: z.string()
});

const lessonParamsSchema = courseParamsSchema.extend({
  lessonId: z.string()
});

const enrollmentParamsSchema = courseParamsSchema.extend({
  enrollmentId: z.string()
});
