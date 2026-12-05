import type { mongo } from "mongoose";
export const date = (value: Date) => value.toISOString().slice(0, 10);
type Session = mongo.ClientSession;
export type Growth =
  | "readersVerified"
  | "verifiedReadersDeleted"
  | "subscribersConfirmed"
  | "activeSubscriptionsEnded";
export const growth = (db: mongo.Db) =>
  db.collection<{ day: string; event: Growth }>("publicationGrowth");
export function countGrowth(
  db: mongo.Db,
  event: Growth,
  at: Date,
  session: Session,
) {
  return growth(db).insertOne({ day: date(at), event }, { session });
}
