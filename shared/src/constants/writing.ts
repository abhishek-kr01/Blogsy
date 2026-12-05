export const writingTasks = {
  IDEAS: "Suggest article ideas",
  TITLES: "Suggest titles",
  OUTLINE: "Create an outline",
  DRAFT: "Write a draft",
  REWRITE: "Rewrite",
  GRAMMAR: "Correct grammar",
  EXPAND: "Expand",
  SHORTEN: "Shorten",
  SUMMARY: "Summarize",
  SEO: "Suggest SEO metadata",
  TAGS: "Suggest tags",
  NEWSLETTER_EXCERPT: "Write a newsletter excerpt",
} as const;
export type WritingTask = keyof typeof writingTasks;
