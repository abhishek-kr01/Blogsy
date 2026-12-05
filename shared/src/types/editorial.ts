export type EditorialNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: EditorialNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
};

export type DraftInput = {
  schemaVersion: 1;
  title: string;
  subtitle: string;
  excerpt: string;
  slug: string;
  editorJson: EditorialNode;
  categoryId: string | null;
  tagIds: string[];
  seriesId: string | null;
  coverAssetId?: string | null;
  coverAlt?: string;
  seo: { title: string; description: string; socialAssetId?: string | null };
  commentsEnabled: boolean;
  featured: boolean;
};

export type TaxonomyKind = "categories" | "tags" | "series";
export type TaxonomyEntry = {
  id: string;
  name: string;
  slug: string;
  description: string;
  active: boolean;
  coverAssetId?: string | null;
};
export type EditorialPage<T> = {
  items: T[];
  page: number;
  total: number;
  limit: number;
};
export type DraftRecord = {
  id: string;
  draftVersion: number;
  updatedAt: string;
  draft: DraftInput;
  generation?: number;
  lifecycle?: "ACTIVE" | "ARCHIVED" | "TRASHED";
  purgeAfter?: string;
  purging?: boolean;
  schedule?: {
    revisionId: string;
    runAt: string;
    timezone: string;
    failure?: string;
    retryAt?: string;
  };
  live?: {
    slug: string;
    publishedAt: string;
    updatedAt: string;
    hasUnpublishedChanges: boolean;
  };
};
export type ArticleListItem = Pick<
  DraftRecord,
  | "id"
  | "draftVersion"
  | "updatedAt"
  | "live"
  | "generation"
  | "schedule"
  | "purgeAfter"
  | "purging"
> & {
  title: string;
  slug: string;
  status: "draft" | "published" | "scheduled" | "archived" | "trashed";
  category: string | null;
  series: string | null;
};
