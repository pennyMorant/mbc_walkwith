import type { Course, CourseLesson } from "@mbc/api-contracts";

export const inMemoryCourseSeed: Course[] = [
  {
    id: "foundations-course",
    title: "Foundations of Faith",
    description: "A four-week class for new believers and new members.",
    teacherName: "Pastor Lee",
    location: "Room 201",
    scheduleText: "Sundays 10:00 AM",
    visibility: "members",
    status: "open",
    capacity: 24,
    enrolledCount: 0,
    lessonCount: 2,
    myEnrollmentStatus: null,
    myCompletedLessonCount: 0,
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z",
    lessons: []
  }
];

export const inMemoryCourseLessonSeed: CourseLesson[] = [
  {
    id: "foundations-lesson-1",
    courseId: "foundations-course",
    title: "Gospel and Grace",
    description: "The heart of the Christian faith.",
    startsAt: "2026-06-07T17:00:00.000Z",
    status: "published",
    position: 0,
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    id: "foundations-lesson-2",
    courseId: "foundations-course",
    title: "Church Life",
    description: "Membership, fellowship, and service.",
    startsAt: "2026-06-14T17:00:00.000Z",
    status: "scheduled",
    position: 1,
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  }
];
