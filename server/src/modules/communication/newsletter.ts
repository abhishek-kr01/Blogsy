import type { mongo } from "mongoose";
import { AccountError } from "../auth/account.ts";
import { ownerAudit } from "../auth/owner.ts";
import type { AuthSettings } from "../auth/settings.ts";
import { library } from "../community/library.ts";
import {
  communications,
  deliveryStates,
  queueCommunication,
  type Campaign,
  type CampaignContent,
  type FrozenContent,
} from "./store.ts";

const stale = () =>
  new AccountError(
    409,
    "VERSION_CONFLICT",
    "The campaign changed. Reload and review it before continuing.",
  );
const missing = () =>
  new AccountError(404, "NOT_FOUND", "This campaign is unavailable.");
type Id = mongo.ObjectId;

export function newsletter(
  db: mongo.Db,
  settings: AuthSettings,
  origin: string,
) {
  const { campaigns, subscribers, deliveries, jobs } = communications(db);
  async function get(id: Id, session?: mongo.ClientSession) {
    const campaign = await campaigns.findOne({ _id: id }, { session });
    if (!campaign) throw missing();
    return campaign;
  }
  async function freeze(
    content: CampaignContent,
    session?: mongo.ClientSession,
  ): Promise<FrozenContent> {
    if (
      !content.subject.trim() ||
      (!content.message.trim() && !content.articleId)
    )
      throw new AccountError(
        422,
        "CAMPAIGN_EMPTY",
        "Add a subject and a message or published article.",
      );
    const article =
      content.articleId &&
      (await library(db).liveArticle(content.articleId, session, !!session));
    return {
      subject: content.subject,
      message: content.message,
      article: article
        ? {
            title: article.title,
            excerpt: article.excerpt,
            href: origin + "/articles/" + article.slug,
          }
        : undefined,
    };
  }
  async function view(row: mongo.WithId<Campaign>, preview = false) {
    const {
      _id,
      articleId,
      subject,
      message,
      status,
      version,
      cutoff,
      createdAt,
      updatedAt,
    } = row;
    const result = {
      id: String(_id),
      articleId: articleId?.toHexString(),
      subject,
      message,
      status,
      version,
      cutoff,
      createdAt,
      updatedAt,
    };
    if (!preview) return result;
    let content = row.frozen;
    if (status === "DRAFT") {
      try {
        content = await freeze(row);
      } catch (cause) {
        if (!(cause instanceof AccountError)) throw cause;
        return {
          ...result,
          previewIssue: cause.message,
          eligibleCount: await subscribers.countDocuments({ status: "ACTIVE" }),
        };
      }
    }
    const latestTest = await jobs.findOne(
      { type: "M5_TEST", target: _id },
      {
        sort: { createdAt: -1, _id: -1 },
        projection: { state: 1, lastError: 1, version: 1, providerId: 1 },
      },
    );
    return {
      ...result,
      preview: content,
      latestTest,
      eligibleCount:
        status === "DRAFT"
          ? await subscribers.countDocuments({ status: "ACTIVE" })
          : undefined,
    };
  }
  return {
    async list(
      page: { page: number; limit: number },
      status?: Campaign["status"],
    ) {
      const filter = status ? { status } : {};
      const rows = await campaigns
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page.page - 1) * page.limit)
        .limit(page.limit)
        .toArray();
      return {
        items: await Promise.all(rows.map((row) => view(row))),
        total: await campaigns.countDocuments(filter),
        ...page,
      };
    },
    async detail(id: Id) {
      return view(await get(id), true);
    },
    async create(
      owner: Id,
      content: CampaignContent,
      session: mongo.ClientSession,
    ) {
      if (content.articleId)
        await library(db).liveArticle(content.articleId, session, true);
      const now = new Date();
      const row: Campaign = {
        ...content,
        status: "DRAFT",
        version: 1,
        createdBy: owner,
        createdAt: now,
        updatedAt: now,
      };
      const result = await campaigns.insertOne(row, { session });
      await ownerAudit(db, owner, "NEWSLETTER_DRAFT_CREATED", session, {
        targetId: String(result.insertedId),
      });
      return view({ ...row, _id: result.insertedId });
    },
    async edit(
      id: Id,
      input: CampaignContent,
      version: number,
      session: mongo.ClientSession,
    ) {
      if (input.articleId)
        await library(db).liveArticle(input.articleId, session, true);
      const { articleId, ...fields } = input;
      const row = await campaigns.findOneAndUpdate(
        { _id: id, status: "DRAFT", version },
        {
          $set: {
            ...fields,
            updatedAt: new Date(),
            ...(articleId ? { articleId } : {}),
          },
          ...(articleId ? {} : { $unset: { articleId: "" } }),
          $inc: { version: 1 },
        },
        { session, returnDocument: "after" },
      );
      if (!row) throw stale();
      return view(row);
    },
    async test(
      id: Id,
      version: number,
      recipient: string,
      key: string,
      session: mongo.ClientSession,
    ) {
      if (!settings.allowlist.includes(recipient))
        throw new AccountError(
          422,
          "RECIPIENT_NOT_ALLOWLISTED",
          "Choose an approved test address.",
        );
      const row = await get(id, session);
      if (row.status !== "DRAFT" || row.version !== version) throw stale();
      const content = await freeze(row, session);
      await queueCommunication(
        db,
        "TEST",
        "campaign-test:" + id + ":" + version + ":" + key,
        id,
        session,
        { recipient, version, content },
      );
      return { status: "QUEUED" };
    },
    async dispatch(
      owner: Id,
      id: Id,
      version: number,
      key: string,
      session: mongo.ClientSession,
    ) {
      if (settings.transport === "resend" && !settings.resendWebhookSecret)
        throw new AccountError(
          503,
          "PROVIDER_UNAVAILABLE",
          "Newsletter delivery reconciliation must be configured before dispatch.",
        );
      const row = await get(id, session);
      if (row.requestKey === key && row.version >= version + 1)
        return view(row);
      if (row.status !== "DRAFT" || row.version !== version) throw stale();
      const frozen = await freeze(row, session);
      const cutoff = new Date();
      const updated = await campaigns.findOneAndUpdate(
        { _id: id, version, status: "DRAFT" },
        {
          $set: {
            frozen,
            cutoff,
            requestKey: key,
            status: "QUEUED",
            updatedAt: cutoff,
          },
          $inc: { version: 1 },
        },
        { session, returnDocument: "after" },
      );
      if (!updated) throw stale();
      await queueCommunication(
        db,
        "EXPAND",
        "campaign-expand:" + id,
        id,
        session,
      );
      await ownerAudit(db, owner, "NEWSLETTER_DISPATCHED", session, {
        targetId: String(id),
      });
      return view(updated);
    },
    async cancel(owner: Id, id: Id, session: mongo.ClientSession) {
      const row = await get(id, session);
      if (row.status === "CANCELLED") return view(row);
      if (row.status !== "QUEUED" && row.status !== "SENDING") throw stale();
      const updated = await campaigns.findOneAndUpdate(
        { _id: id, status: row.status, version: row.version },
        {
          $set: { status: "CANCELLED", updatedAt: new Date() },
          $inc: { version: 1 },
        },
        { session, returnDocument: "after" },
      );
      if (!updated) throw stale();
      await ownerAudit(db, owner, "NEWSLETTER_CANCELLED", session, {
        targetId: String(id),
      });
      return view(updated);
    },
    async results(
      id: Id,
      page: { page: number; limit: number },
      status?: (typeof deliveryStates)[number],
    ) {
      await get(id);
      const filter = { campaignId: id, ...(status ? { status } : {}) };
      const [rows, counts] = await Promise.all([
        deliveries
          .find(filter)
          .sort({ _id: 1 })
          .skip((page.page - 1) * page.limit)
          .limit(page.limit)
          .toArray(),
        deliveries
          .aggregate<{ _id: string; count: number }>([
            { $match: { campaignId: id } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ])
          .toArray(),
      ]);
      return {
        items: rows.map(({ _id, status, attempts, lastError }) => ({
          id: String(_id),
          status,
          attempts,
          lastError,
        })),
        counts: Object.fromEntries(counts.map((row) => [row._id, row.count])),
        total: await deliveries.countDocuments(filter),
        ...page,
      };
    },
  };
}
