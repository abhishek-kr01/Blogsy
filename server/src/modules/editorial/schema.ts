import { z } from "zod";

export const objectId = z.string().regex(/^[a-f0-9]{24}$/);
export const slugInput = z
  .string()
  .trim()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const taxonomyInput = z
  .object({
    name: z.string().trim().min(1).max(100),
    slug: slugInput,
    description: z.string().trim().max(600).default(""),
    active: z.boolean().default(true),
    coverAssetId: objectId.nullable().optional(),
  })
  .strict();
export const draftInput = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string().max(200),
    subtitle: z.string().max(220),
    excerpt: z.string().max(600),
    slug: slugInput,
    editorJson: z.record(z.string(), z.unknown()),
    categoryId: objectId.nullable(),
    tagIds: z
      .array(objectId)
      .max(20)
      .refine((ids) => ids.length === new Set(ids).size),
    seriesId: objectId.nullable(),
    coverAssetId: objectId.nullable().optional(),
    coverAlt: z.string().max(300).optional(),
    seo: z
      .object({
        title: z.string().max(120),
        description: z.string().max(320),
        socialAssetId: objectId.nullable().optional(),
      })
      .strict(),
    commentsEnabled: z.boolean(),
    featured: z.boolean(),
  })
  .strict();
export const draftVersion = z
  .number()
  .int()
  .min(1)
  .max(Number.MAX_SAFE_INTEGER - 1);
export const paging = z.object({
  q: z.string().trim().max(120).default(""),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export const articleQuery = paging.extend({
  status: z
    .enum(["all", "draft", "published", "scheduled", "archived", "trashed"])
    .default("all"),
  sort: z.enum(["updated", "created", "title"]).default("updated"),
});
export const taxonomyKinds = ["categories", "tags", "series"] as const;
