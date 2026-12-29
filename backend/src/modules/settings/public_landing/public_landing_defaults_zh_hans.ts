import type { PublicLandingAction } from "@mbc/api-contracts";

// The base content every other locale localizes. Its updatedAt is added
// where the defaults are assembled.
export const publicLandingZhHansDefaults = {
  locale: "zh-Hans",
  timeZone: "America/Los_Angeles",
  identity: {
    name: "示例教会",
    englishName: "Example Church",
    brandMark: "",
    logoUrl: "/logo.png",
    mission: "敬拜神，彼此相爱，服事邻舍",
    welcome: "欢迎来到示例教会。我们一起敬拜、学习圣经，也彼此扶持。"
  },
  hero: {
    kicker: "Example Church",
    title: "示例教会",
    mission: "敬拜神，彼此相爱，服事邻舍",
    body: "欢迎来到示例教会。我们一起敬拜、学习圣经，也彼此扶持。",
    imageUrl: "",
    primaryActions: [
      action("hero-new", "我是新朋友", "#service", "mdi-hand-heart")
    ]
  },
  mission: {
    eyebrow: "我们的方向",
    title: "教会生活的三个方向",
    body: "教会的聚会、课程和服事都围绕这三件事。",
    pillars: [
      {
        title: "敬拜神",
        iconName: "mdi-cross",
        body: "在主日崇拜、祷告和读经中一起亲近神。"
      },
      {
        title: "彼此相爱",
        iconName: "mdi-account-heart-outline",
        body: "在小组和日常关怀中认识彼此、互相扶持。"
      },
      {
        title: "服事邻舍",
        iconName: "mdi-hand-heart",
        body: "把神的爱带到家庭、社区和有需要的人当中。"
      }
    ]
  },
  service: {
    eyebrow: "第一次来",
    title: "欢迎你这个主日来到我们当中",
    body: "我们期待与你一同敬拜、认识真道，也在聚会后继续彼此扶持、同行。",
    imageUrl: "",
    facts: [],
    actions: []
  },
  schedule: {
    eyebrow: "固定聚会",
    title: "一周中的教会生活",
    body: "主日之外，教会每周还有这些聚会，欢迎你来参加。",
    items: []
  },
  people: {
    eyebrow: "认识我们",
    title: "牧者与同工",
    body: "认识服事教会与社区的牧者和同工。",
    items: []
  },
  events: {
    eyebrow: "近期活动",
    title: "一起参与教会生活",
    body: "最近的教会活动，欢迎一起参加。",
    emptyText: "目前没有已发布的近期活动。",
    maxItems: 6,
    items: []
  },
  gallery: {
    eyebrow: "教会剪影",
    title: "在真实的相聚中彼此同行",
    body: "从敬拜、团契、课程到社区服事，记录我们一起经历的教会生活。",
    items: []
  },
  entrance: {
    eyebrow: "下一步",
    title: "从这里开始认识我们",
    body: "从这里迈出下一步，我们很乐意陪你同行。",
    actions: []
  },
  app: {
    eyebrow: "WalkWith App",
    title: "在一周中继续与教会同行",
    body: "WalkWith 会帮助会友读经、回顾主日信息、跟进教会生活与重要提醒，在忙碌的一周中仍与教会保持连接。",
    previewTitle: "WalkWith",
    previewItems: [
      "今日读经 · 约翰福音 15",
      "主日信息 · 一周回顾",
      "活动提醒 · 主日崇拜"
    ],
    highlights: [
      {
        title: "读经与朗读",
        iconName: "mdi-book-open-page-variant",
        body: "安静阅读圣经，也可以让 App 为你朗读经文。"
      },
      {
        title: "讲道与学习",
        iconName: "mdi-headphones",
        body: "回顾主日信息、讲章要点与经文引用，帮助一周中继续思想神的话。"
      },
      {
        title: "活动与通知",
        iconName: "mdi-calendar-heart",
        body: "查看近期活动、周报和提醒，让教会生活更容易跟上。"
      },
      {
        title: "个人账户",
        iconName: "mdi-account-heart-outline",
        body: "在一处管理你的会友资料和通知设置。"
      }
    ],
    actions: []
  },
  contact: {
    eyebrow: "联系教会",
    title: "示例教会",
    // The mission stands at the top of the page and in its pillars.
    body: "",
    address: "",
    links: [],
    copyright: "© Example Church"
  },
  footerActions: [
    action("footer-top", "回到顶部", "#top", "mdi-arrow-up")
  ]
};

function action(
  id: string,
  title: string,
  href: string,
  iconName: string,
  subtitle: string | null = null,
  kind: PublicLandingAction["kind"] = "anchor",
  target: PublicLandingAction["target"] = "same_tab"
): PublicLandingAction {
  return {
    id,
    title,
    subtitle,
    href,
    iconName,
    kind,
    target,
    sort: 0
  };
}
