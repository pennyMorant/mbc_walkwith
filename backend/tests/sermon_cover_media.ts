import type { SermonCoverMedia } from "../src/modules/sermons/sermon.service.js";

/** A media library without pictures, for sermon tests that use no cover. */
export const noSermonCovers: SermonCoverMedia = {
  assertPublicImageReference: async () => {},
  findPublicByIds: async () => new Map()
};
