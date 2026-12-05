export type PublicTerm = { name: string; slug: string };
export type PublicTopic = PublicTerm & {
  description: string;
  count: number;
  href: string;
};
export type PublicCard = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  cover: { src: string; alt: string } | null;
  minutes: number;
  featured: boolean;
  category: PublicTerm | null;
};
export type PublicArticle = PublicCard & {
  subtitle: string;
  html: string;
  headings: { id: string; text: string; level: number }[];
  author: string;
  tags: PublicTerm[];
  series: PublicTerm | null;
  seoTitle: string;
  seoDescription: string;
  socialImage?: string;
  items: PublicCard[];
  previous: PublicCard | null;
  next: PublicCard | null;
};
