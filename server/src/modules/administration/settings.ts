import { mongo } from "mongoose";
import { z } from "zod";
import { AccountError } from "../auth/account.ts";
import { authCollections } from "../auth/store.ts";
import { mediaReferences } from "../media/store.ts";
import { objectId } from "../editorial/schema.ts";

const text = (length: number) => z.string().trim().max(length);
export const publicPages = [
  "about",
  "help",
  "privacy",
  "terms",
  "community-guidelines",
] as const;
const settingsInput = z
  .object({
    name: text(80).min(1),
    description: text(300),
    authorName: text(100),
    authorBio: text(2000),
    brandAssetId: objectId.nullable(),
    brandAlt: text(160),
    seoTitle: text(120),
    seoDescription: text(320),
    commentsEnabled: z.boolean(),
    defaultCategoryId: objectId.nullable(),
    moderationNotices: z.boolean(),
    deliveryNotices: z.boolean(),
    optionalCommunityEmail: z.boolean(),
    aiDailyLimit: z.number().int().min(1).max(100).nullable(),
    supportUrl: text(512).refine((value) => {
      if (!value) return true;
      const url = URL.parse(value);
      return (
        url?.protocol === "https:" &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      );
    }),
    pages: z
      .object(
        Object.fromEntries(
          publicPages.map((name) => [name, text(3500)]),
        ) as Record<(typeof publicPages)[number], ReturnType<typeof text>>,
      )
      .strict(),
  })
  .strict()
  .refine(({ brandAssetId, brandAlt }) => !brandAssetId || Boolean(brandAlt), {
    path: ["brandAlt"],
    message: "Describe the brand image.",
  });
export const settingsUpdate = z
  .object({
    expectedVersion: z.number().int().nonnegative(),
    settings: settingsInput,
  })
  .strict();
export type PublicationSettings = z.output<typeof settingsInput>;
const defaults: PublicationSettings = {
  name: "Blogsy",
  description: "",
  authorName: "",
  authorBio: "",
  brandAssetId: null,
  brandAlt: "",
  seoTitle: "",
  seoDescription: "",
  commentsEnabled: true,
  defaultCategoryId: null,
  moderationNotices: true,
  deliveryNotices: true,
  optionalCommunityEmail: true,
  aiDailyLimit: null,
  supportUrl: "",
  pages: {
    about: "",
    help: "",
    privacy: "",
    terms: "",
    "community-guidelines": "",
  },
};
const collection = (db: mongo.Db) =>
  db.collection<{
    _id: mongo.ObjectId;
    version: number;
    value: PublicationSettings;
  }>("publicationSettings");
export const publicationId = new mongo.ObjectId("000000000000000000000001");
export async function readSettings(
  db: mongo.Db,
  session?: mongo.ClientSession,
) {
  const saved = await collection(db).findOne(
    { _id: publicationId },
    { session },
  );
  return { version: saved?.version ?? 0, value: saved?.value ?? defaults };
}

export async function updateSettings(
  db: mongo.Db,
  owner: mongo.ObjectId,
  input: z.output<typeof settingsUpdate>,
  session: mongo.ClientSession,
) {
  const current = await readSettings(db, session);
  if (current.version !== input.expectedVersion)
    throw new AccountError(
      409,
      "SETTINGS_CONFLICT",
      "Publication settings changed. Reload before saving.",
    );
  const value = input.settings;
  if (
    value.defaultCategoryId &&
    !(
      await db.collection("categories").updateOne(
        {
          _id: new mongo.ObjectId(value.defaultCategoryId),
          active: true,
        },
        { $inc: { referenceVersion: 1 } },
        { session },
      )
    ).matchedCount
  )
    throw new AccountError(
      422,
      "INVALID_CATEGORY",
      "Select an active default category.",
    );
  await mediaReferences(
    db,
    session,
    "SETTINGS",
    publicationId,
    owner,
    value.brandAssetId
      ? [{ assetId: new mongo.ObjectId(value.brandAssetId), fieldKey: "brand" }]
      : [],
    "BRAND",
  );
  const version = current.version + 1;
  await collection(db).updateOne(
    { _id: publicationId },
    { $set: { version, value } },
    { upsert: true, session },
  );
  await authCollections(db).activity.insertOne(
    {
      actorId: owner,
      entityId: publicationId,
      entityType: "USER",
      action: "PUBLICATION_SETTINGS_UPDATED",
      safeMetadata: {},
      createdAt: new Date(),
    },
    { session },
  );
  return { version, value };
}

export async function publicSettings(db: mongo.Db) {
  const { value, version } = await readSettings(db);
  const {
    name,
    description,
    authorName,
    authorBio,
    brandAssetId,
    brandAlt,
    seoTitle,
    seoDescription,
    supportUrl,
    pages,
  } = value;
  return {
    name,
    description,
    authorName,
    authorBio,
    brandImage: brandAssetId
      ? "/api/v1/media/" + brandAssetId + "/default"
      : "",
    brandAlt,
    seoTitle,
    seoDescription,
    supportUrl,
    pages,
    configured: version > 0,
  };
}
