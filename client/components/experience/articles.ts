import cover from "@/src/assets/blog_pic_9.png";

export type ArticleSummary = {
  slug: string;
  title: string;
  excerpt?: string;
  topic: string;
  date: string;
  dateIso: string;
  minutes: number;
  cover?: typeof cover;
};

export const articles = [
  {
    slug: "quiet-systems",
    title: "Designing quiet systems that fail gracefully",
    excerpt:
      "How bounded queues and clear failure boundaries make everyday software easier to operate.",
    topic: "Software engineering",
    date: "November 28, 2026",
    dateIso: "2026-11-28",
    minutes: 4,
    cover,
  },
  {
    slug: "small-notebooks",
    title: "What small notebooks teach us about paying attention",
    excerpt:
      "A simple practice for keeping track of what you notice and what you learn.",
    topic: "Writing and craft",
    date: "November 20, 2026",
    dateIso: "2026-11-20",
    minutes: 1,
  },
  {
    slug: "small-review-checklists",
    title: "A review checklist for the work you do every week",
    topic: "Writing and craft",
    date: "November 12, 2026",
    dateIso: "2026-11-12",
    minutes: 1,
  },
] as const satisfies readonly ArticleSummary[];
