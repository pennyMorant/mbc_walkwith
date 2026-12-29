import type { PublicLandingAction } from "@mbc/api-contracts";

// The base content every other locale localizes. Its updatedAt is added
// where the defaults are assembled.
export const publicLandingZhHansDefaults = {
  locale: "zh-Hans",
  timeZone: "America/Los_Angeles",
  identity: {
    name: "格兰朵拉国语浸信会",
    englishName: "Mandarin Baptist Church of Glendora",
    brandMark: "MBCG",
    logoUrl: "/mbc_web_logo.png",
    mission: "造就门徒，差派工人，领人归主",
    welcome:
      "在 Glendora 一起敬拜、学习真道、彼此扶持，并把福音带进家庭、社区与世界。"
  },
  hero: {
    kicker: "Mandarin Baptist Church of Glendora",
    title: "格兰朵拉国语浸信会",
    mission: "造就门徒，差派工人，领人归主",
    body: "在 Glendora 一起敬拜、学习真道、彼此扶持，并把福音带进家庭、社区与世界。",
    imageUrl: "",
    primaryActions: [
      action("hero-new", "我是新朋友", "#service", "mdi-hand-heart")
    ]
  },
  mission: {
    eyebrow: "我们的方向",
    title: "以大使命塑造教会生活",
    body: "教会的每一个聚会、课程、关怀和服事，都围绕这三个方向展开。",
    pillars: [
      {
        title: "造就门徒",
        iconName: "mdi-book-open-page-variant",
        body: "透过主日崇拜、主日学、圣经阅读和课程，帮助弟兄姊妹在真道上扎根。"
      },
      {
        title: "差派工人",
        iconName: "mdi-account-hard-hat",
        body: "装备同工参与敬拜、关怀、儿童青少年、团契、小组、课程与社区服事。"
      },
      {
        title: "领人归主",
        iconName: "mdi-cross",
        body: "以福音为中心欢迎新朋友，透过祷告、陪伴、活动邀请和见证，把人带到基督面前。"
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
    eyebrow: "MBCG WalkWith App",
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
    title: "格兰朵拉国语浸信会",
    // The mission stands at the top of the page and in its pillars.
    body: "",
    address: "",
    links: [],
    copyright: "©2026 Mandarin Baptist Church of Glendora"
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
