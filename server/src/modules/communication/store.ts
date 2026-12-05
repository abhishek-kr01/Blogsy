import { mongo } from "mongoose";
import { day } from "../auth/crypto.ts";

type Id = mongo.ObjectId;
export const subscriberStates = [
  "PENDING",
  "ACTIVE",
  "UNSUBSCRIBED",
  "SUPPRESSED",
] as const;
export const campaignStates = [
  "DRAFT",
  "QUEUED",
  "SENDING",
  "COMPLETED",
  "PARTIAL_FAILED",
  "CANCELLED",
] as const;
export const deliveryStates = [
  "QUEUED",
  "SENDING",
  "ACCEPTED",
  "DELIVERED",
  "FAILED",
  "SKIPPED",
  "UNKNOWN",
] as const;
export type Subscriber = {
  addressKey: string;
  email?: string;
  status: (typeof subscriberStates)[number];
  version: number;
  source: "PUBLIC" | "ACCOUNT";
  requestedAt: Date;
  confirmedAt?: Date;
  stoppedAt?: Date;
  tokenDigest?: string;
  tokenExpiresAt?: Date;
};
export type CampaignContent = {
  subject: string;
  message: string;
  articleId?: Id;
};
export type FrozenContent = {
  subject: string;
  message: string;
  article?: { title: string; excerpt?: string; href: string };
};
export type Campaign = CampaignContent & {
  createdBy: Id;
  createdAt: Date;
  updatedAt: Date;
  status: (typeof campaignStates)[number];
  version: number;
  frozen?: FrozenContent;
  requestKey?: string;
  cutoff?: Date;
  cursor?: Id;
  expanded?: boolean;
  reconciliationVersion?: number;
};
export type Delivery = {
  campaignId: Id;
  subscriptionId: Id;
  consentVersion: number;
  status: (typeof deliveryStates)[number];
  providerId?: string;
  leaseUntil?: Date;
  claimToken?: string;
  attempted?: boolean;
  attempts: number;
  runAt: Date;
  eventRank?: number;
  lastError?: string;
};
export type ProviderEvent = {
  eventId: string;
  providerId: string;
  kind: string;
  deliveryId?: Id;
  reconciled?: boolean;
  nextCheck?: Date;
  createdAt: Date;
  expiresAt: Date;
};
export type CommunicationJob = {
  type: "M5_CONFIRM" | "M5_TEST" | "M5_NOTICE" | "M5_PUBLICATION" | "M5_EXPAND";
  businessKey: string;
  target: Id;
  state:
    | "READY"
    | "RETRY"
    | "RUNNING"
    | "SUCCEEDED"
    | "DEAD"
    | "NEEDS_REVIEW"
    | "CANCELLED";
  attempts: number;
  runAt: Date;
  deliverBy: Date;
  maxAttempts: number;
  generation: number;
  createdAt: Date;
  updatedAt: Date;
  claimToken?: string;
  leaseUntil?: Date;
  expiresAt?: Date;
  attempted?: boolean;
  providerId?: string;
  lastError?: string;
  encryptedToken?: string;
  version?: number;
  recipient?: string;
  content?: FrozenContent;
  cursor?: Id;
};
export const communications = (db: mongo.Db) => ({
  subscribers: db.collection<Subscriber>("newsletterSubscriptions"),
  campaigns: db.collection<Campaign>("newsletterCampaigns"),
  deliveries: db.collection<Delivery>("newsletterDeliveries"),
  events: db.collection<ProviderEvent>("providerEvents"),
  jobs: db.collection<CommunicationJob>("jobs"),
});
export async function migrateCommunication(db: mongo.Db) {
  const { subscribers, campaigns, deliveries, events } = communications(db);
  await Promise.all([
    db
      .collection("suggestions")
      .createIndexes([
        { key: { userId: 1, createdAt: -1, _id: -1 } },
        { key: { status: 1, type: 1, createdAt: -1 } },
      ]),
    db
      .collection("contactMessages")
      .createIndexes([
        { key: { status: 1, createdAt: -1 } },
        { key: { userId: 1 } },
      ]),
    subscribers.createIndexes([
      { key: { addressKey: 1 }, unique: true },
      { key: { status: 1, _id: 1 } },
      {
        key: { tokenDigest: 1 },
        unique: true,
        partialFilterExpression: { tokenDigest: { $type: "string" } },
      },
    ]),
    campaigns.createIndex({ status: 1, createdAt: -1, _id: -1 }),
    campaigns.createIndex({ cutoff: 1 }),
    deliveries.createIndexes([
      { key: { campaignId: 1, subscriptionId: 1 }, unique: true },
      {
        key: { providerId: 1 },
        unique: true,
        partialFilterExpression: { providerId: { $type: "string" } },
      },
      { key: { status: 1, runAt: 1, _id: 1 } },
      { key: { status: 1, leaseUntil: 1 } },
      { key: { campaignId: 1, status: 1, _id: 1 } },
    ]),
    events.createIndexes([
      { key: { eventId: 1 }, unique: true },
      { key: { providerId: 1, reconciled: 1 } },
      { key: { reconciled: 1, nextCheck: 1 } },
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]),
  ]);
}
export async function queueCommunication(
  db: mongo.Db,
  kind: "CONFIRM" | "TEST" | "NOTICE" | "PUBLICATION" | "EXPAND",
  businessKey: string,
  target: Id,
  session: mongo.ClientSession,
  fields: Partial<
    Pick<
      CommunicationJob,
      "encryptedToken" | "version" | "recipient" | "content"
    >
  > = {},
) {
  const now = new Date();
  const id = new mongo.ObjectId();
  const result = await communications(db).jobs.updateOne(
    { businessKey },
    {
      $setOnInsert: {
        ...fields,
        _id: id,
        businessKey,
        target,
        type: `M5_${kind}` as const,
        state: "READY",
        attempts: 0,
        maxAttempts: 5,
        generation: 1,
        runAt: now,
        createdAt: now,
        updatedAt: now,
        deliverBy: new Date(
          now.getTime() +
            (kind === "EXPAND" || kind === "PUBLICATION" ? 7 : 1) * day,
        ),
      },
    },
    { upsert: true, session },
  );
  return (
    result.upsertedId ??
    (await communications(db).jobs.findOne({ businessKey }, { session }))!._id
  );
}
