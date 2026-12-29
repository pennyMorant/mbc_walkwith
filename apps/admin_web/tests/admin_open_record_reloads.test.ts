import { usePageHarness } from "./support/page_harness";

import { expect, test } from "bun:test";

import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";

const api = usePageHarness();
const times = { createdAt: "2031-03-01T10:00:00.000Z", updatedAt: "2031-03-01T10:00:00.000Z" };
const page = (...items: object[]) => ({ items, nextCursor: null });

test("a registration command keeps the post's revision with the form it was opened with", async () => {
  const post = {
    id: "p1", revision: 3, sourceLocale: "en", type: "event", title: "Picnic", body: "First text", meta: "", location: "",
    iconName: "church", startsAt: times.createdAt, endsAt: null, visibility: "public", imageMediaId: null,
    imageUrl: null, sort: 0, ctaLabel: null, ctaUrl: null, registrationEnabled: true,
    registrationCapacity: null, registrationDeadline: null, registrationAllowCancellation: true,
    registrationMaxPartySize: 1, status: "draft", publishedAt: null, ...times
  };
  const registration = { id: "r1", lifePostId: "p1", attendeeName: "Ana", partySize: 1, status: "registered", ...times };
  let listed: object = post;
  api.on("GET /life-posts", () => page(listed));
  api.on("PATCH /life-posts/p1/registrations/r1", () => ({ ...registration, status: "cancelled" }));
  const life = api.runController(useLifePostsPageController);
  await api.settle();
  life.openPost(life.posts.value[0]!);
  // Another admin saved the text meanwhile.
  listed = { ...post, revision: 4, body: "Another admin's text", registrationSummary: { waitlistedCount: 7 } };
  life.updateRegistrationStatus({ registrationId: "r1", status: "cancelled" });
  await api.settle(40);
  expect(life.posts.value[0]!.revision).toBe(4);
  expect(life.selectedPost.value?.registrationSummary).toEqual(life.posts.value[0]!.registrationSummary);
  expect(life.form.body).toBe("First text");
  expect(life.selectedPost.value).toMatchObject({ revision: 3, body: "First text" });
});
