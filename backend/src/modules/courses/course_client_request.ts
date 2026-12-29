import type {
  CourseCreateRequest,
  CourseLessonCreateRequest
} from "@mbc/api-contracts";

import {
  canonicalTime,
  keyedCreate
} from "../../shared/idempotency/keyed_create.js";

export type CourseCreateRecord = ReturnType<typeof courseCreateRecord>;
export type CourseLessonCreateRecord = ReturnType<
  typeof courseLessonCreateRecord
>;

/** An admin's new course as it is stored, with its client request. */
export function courseCreateRecord(input: CourseCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    title: input.title.trim(),
    description: input.description.trim(),
    teacherName: input.teacherName.trim(),
    location: input.location.trim(),
    scheduleText: input.scheduleText.trim(),
    visibility: input.visibility,
    status: input.status,
    capacity: input.capacity ?? null
  });
}

/** An admin's new lesson as it is stored; its id is unique in the course. */
export function courseLessonCreateRecord(input: CourseLessonCreateRequest) {
  return keyedCreate(input.clientRequestId, {
    title: input.title.trim(),
    description: input.description.trim(),
    startsAt: canonicalTime(input.startsAt),
    status: input.status,
    position: input.position
  });
}
