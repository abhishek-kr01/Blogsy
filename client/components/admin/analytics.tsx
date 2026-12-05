"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  CollectionState,
  useCollection,
} from "@/components/experience/feedback";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/fields";

type Daily = {
  day: string;
  views: number;
  readersVerified: number;
  verifiedReadersDeleted: number;
  subscribersConfirmed: number;
  activeSubscriptionsEnded: number;
};
type Topic = { _id: string; name: string; views: number };
type Report = {
  from: string;
  to: string;
  trackedFrom: string | null;
  views: number;
  likes: number;
  bookmarks: number;
  comments: number;
  activeReaders: number;
  activeSubscribers: number;
  topArticles: { _id: string; title: string; slug: string; views: number }[];
  categoryTopics: Topic[];
  tagTopics: Topic[];
  newsletter: Record<string, number>;
  timeline: Daily[];
};

function Figures({ values }: { values: [string, number][] }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {values.map(([name, count]) => (
        <div key={name}>
          <dt className="ds-support">{name}</dt>
          <dd className="ds-ui-heading tabular-nums">
            {count.toLocaleString()}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function StudioAnalytics() {
  const [query, setQuery] = useState("");
  const report = useCollection<Report>("/admin/analytics" + query);
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const key of ["from", "to"])
      if (values.get(key)) params.set(key, String(values.get(key)));
    const next = params.size ? "?" + params : "";
    if (next === query) report.refresh();
    else setQuery(next);
  }
  const data = report.data;
  const tracked = !!data?.trackedFrom && data.to >= data.trackedFrom;
  const sum = (key: Exclude<keyof Daily, "day">) =>
    data?.timeline.reduce((total, row) => total + row[key], 0) ?? 0;
  return (
    <section className="grid max-w-5xl gap-5">
      <h1 className="ds-studio-title">Analytics</h1>
      <form
        method="post"
        onSubmit={filter}
        className="grid max-w-xl items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
      >
        <Field id="analytics-from" label="From date (UTC)">
          <Input id="analytics-from" name="from" type="date" />
        </Field>
        <Field id="analytics-to" label="To date (UTC)">
          <Input id="analytics-to" name="to" type="date" />
        </Field>
        <Button variant="outline" type="submit">
          Apply dates
        </Button>
      </form>
      <CollectionState
        error={report.error}
        loading={!data}
        retry={report.refresh}
      />
      {data && (
        <>
          <p className="ds-support">
            {data.from} through {data.to} UTC. View and growth tracking{" "}
            {data.trackedFrom
              ? "started " + data.trackedFrom
              : "has no recorded start date"}
            . Counts before tracking began are unavailable.
          </p>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Reading and engagement</h2>
            <Figures
              values={[
                ...(tracked
                  ? [["Valid article views", data.views] as [string, number]]
                  : []),
                ["Article likes", data.likes],
                ["Bookmarks", data.bookmarks],
                ["Approved comments", data.comments],
              ]}
            />
            <p className="ds-support">
              Views count eligible visits. Engagement counts items that remain
              on live articles and were added or approved in this period.
            </p>
          </section>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Popular articles and topics</h2>
            <p className="ds-support">
              Ranked by valid views on live articles. Views count toward each
              article’s current category and tags.
            </p>
            {!data.topArticles.length ? (
              <p>No eligible views on live articles in this period.</p>
            ) : (
              <ol className="grid gap-2">
                {data.topArticles.map((row) => (
                  <li
                    key={row._id}
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <Link
                      className="break-words underline"
                      href={"/articles/" + row.slug}
                    >
                      {row.title}
                    </Link>
                    <span>{row.views.toLocaleString()} views</span>
                  </li>
                ))}
              </ol>
            )}
            {(
              [
                ["Categories", data.categoryTopics],
                ["Tags", data.tagTopics],
              ] as const
            ).map(
              ([name, topics]) =>
                !!topics.length && (
                  <div className="grid gap-2" key={name}>
                    <h3 className="ds-label">{name}</h3>
                    <ol className="flex flex-wrap gap-x-4 gap-y-2">
                      {topics.map((topic) => (
                        <li key={topic._id} className="break-words">
                          {topic.name} · {topic.views.toLocaleString()} views
                        </li>
                      ))}
                    </ol>
                  </div>
                ),
            )}
          </section>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Audience growth</h2>
            <Figures
              values={[
                ["Active verified readers now", data.activeReaders],
                ["Active subscribers now", data.activeSubscribers],
                ["Verified readers added", sum("readersVerified")],
                ["Verified accounts deleted", sum("verifiedReadersDeleted")],
                ["Newsletter confirmations", sum("subscribersConfirmed")],
                ["Active subscriptions ended", sum("activeSubscriptionsEnded")],
                [
                  "Net subscriber change recorded",
                  sum("subscribersConfirmed") - sum("activeSubscriptionsEnded"),
                ],
              ]}
            />
          </section>
          <section className="grid gap-3 rounded-lg border border-border bg-card p-4">
            <h2 className="ds-ui-heading">Newsletter delivery</h2>
            <p className="ds-support">
              Current delivery outcomes for campaigns dispatched in the selected
              UTC period.
            </p>
            <Figures
              values={(
                [
                  ["Provider accepted", "ACCEPTED"],
                  ["Delivered", "DELIVERED"],
                  ["Failed", "FAILED"],
                  ["Skipped", "SKIPPED"],
                  ["Uncertain", "UNKNOWN"],
                  ["Queued", "QUEUED"],
                  ["Sending", "SENDING"],
                ] as const
              ).map(([title, key]) => [title, data.newsletter[key] ?? 0])}
            />
          </section>
          <section className="grid gap-3">
            <h2 className="ds-ui-heading">Daily activity</h2>
            <div
              role="region"
              aria-label="Daily activity table"
              tabIndex={0}
              className="max-w-full overflow-x-auto rounded-lg border border-border"
            >
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  Tracked daily counts in UTC
                </caption>
                <thead className="bg-card">
                  <tr>
                    {[
                      "Date (UTC)",
                      "Views",
                      "Readers verified",
                      "Verified accounts deleted",
                      "Confirmed subscriptions",
                      "Ended subscriptions",
                    ].map((name) => (
                      <th key={name} scope="col" className="p-3">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.timeline
                    .filter(
                      (row) => data.trackedFrom && row.day >= data.trackedFrom,
                    )
                    .map((row) => (
                      <tr key={row.day}>
                        <th
                          scope="row"
                          className="whitespace-nowrap p-3 font-medium"
                        >
                          {row.day}
                        </th>
                        {[
                          row.views,
                          row.readersVerified,
                          row.verifiedReadersDeleted,
                          row.subscribersConfirmed,
                          row.activeSubscriptionsEnded,
                        ].map((count, index) => (
                          <td key={index} className="p-3 tabular-nums">
                            {count.toLocaleString()}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  );
}
