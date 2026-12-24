import type { Sermon } from "@mbc/api-contracts";

/** The sermon the in-memory repository starts with (mock-data mode, tests). */
export const seedSermons: Sermon[] = [
  {
    id: "sermon-romans-hope",
    revision: 0,
    sourceLocale: "en",
    title: "Hope in Suffering",
    speaker: "Pastor David Chen",
    sermonDate: "2026-05-03",
    series: "Romans",
    topics: ["Hope", "Suffering"],
    primaryReference: "Romans 8:18-30",
    summary:
      "A sermon on how the Spirit helps believers in weakness and forms hope through suffering.",
    durationSeconds: 2380,
    thumbnailUrl: null,
    audio: emptyAudio(),
    status: "published",
    publishedAt: "2026-05-03T18:00:00.000Z",
    outline: [
      {
        title: "Present suffering",
        startSeconds: 120,
        summary:
          "Paul does not deny suffering, but sets it beside future glory."
      },
      {
        title: "The Spirit helps",
        startSeconds: 840,
        summary:
          "The Spirit intercedes for believers when prayer feels impossible."
      }
    ],
    references: [
      {
        reference: "Romans 8:28",
        verseId: "rom.8.28",
        note: "Core sermon verse",
        startSeconds: 1500
      }
    ],
    transcript: {
      text: "",
      source: "seed",
      updatedAt: "2026-05-03T18:00:00.000Z"
    },
    reviewMarkdown: null,
    processingMetadata: null,
    createdAt: "2026-05-03T18:00:00.000Z",
    updatedAt: "2026-05-03T18:00:00.000Z"
  }
];

export function emptyAudio(): Sermon["audio"] {
  return {
    url: null,
    fileName: null,
    mimeType: null,
    sizeBytes: 0,
    status: "missing",
    uploadedAt: null
  };
}
