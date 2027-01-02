import { describe, expect, it } from "vitest";

import {
  notificationPayloadForLocale,
  type NotificationIntent
} from "../src/modules/notifications/notification_intent_copy.js";

const intent = (type: NotificationIntent["type"], title: string): NotificationIntent => ({
  type,
  title,
  body: "内容",
  route: null,
  data: {},
  audience: "public",
  sourceType: "sermon",
  sourceId: "1",
  dedupeKey: "1",
  preference: "sermonPublished"
});

describe("notification language", () => {
  it("writes its own words in the reader's language when the content has no translation", () => {
    const title = (type: NotificationIntent["type"], text: string) =>
      notificationPayloadForLocale(intent(type, text), "zh-Hans").title;
    expect(title("sermon_published", "New sermon: 马可福音 1:1")).toBe("新讲道：马可福音 1:1");
    expect(title("life_post_published", "管理员写的标题")).toBe("管理员写的标题");
    expect(
      notificationPayloadForLocale(intent("prayer_update_published", "Prayer update"), "zh-Hans")
    ).toMatchObject({ title: "代祷更新", body: "有新的代祷事项。" });
  });
});
