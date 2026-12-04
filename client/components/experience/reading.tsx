import Image from "next/image";
import Link from "next/link";
import { Bookmark, Heart } from "lucide-react";
import {
  ArticleMetadata,
  TopicLink,
} from "@/components/editorial/article-card";
import {
  CodeBlock,
  Contents,
  EditorialFigure,
  EditorialProse,
  EngagementBar,
  Quote,
} from "@/components/editorial/reading";
import { CommentThread, Identity } from "@/components/shared/community";
import { Breadcrumb } from "@/components/shared/navigation";
import { Button } from "@/components/ui/button";
import { Table, TableCell, TableHeading } from "@/components/ui/data";
import { Alert, EmptyState, Status } from "@/components/ui/feedback";
import { articles, type ArticleSummary } from "./articles";
import { StoryCard } from "./publication";

const sections = [
  { id: "boundaries", label: "Start with clear boundaries" },
  { id: "recovery", label: "Make recovery visible" },
];

function Discussion({ state }: { state?: string }) {
  return (
    <section
      id="discussion"
      className="grid scroll-mt-[var(--header-height)] gap-4"
      aria-labelledby="discussion-heading"
    >
      <h2 id="discussion-heading" className="ds-editorial-heading">
        Discussion
      </h2>
      {state === "closed" ? (
        <Alert title="Discussion closed">
          This illustrative conversation is read-only.
        </Alert>
      ) : state === "empty" ? (
        <EmptyState title="No comments yet">
          New comments are unavailable in this specimen.
        </EmptyState>
      ) : (
        <>
          {state === "reader" || state === "pending" ? (
            <Alert title="Reader view">
              Comment submission is unavailable in this specimen.
            </Alert>
          ) : (
            <p className="ds-support">
              <Link href="/sign-in">Sign in</Link> to view the reader sign-in
              presentation.
            </p>
          )}
          <CommentThread
            comment={{
              name: "Mira (example reader)",
              initials: "ME",
              timeLabel: "November 29 · Illustrative comment",
              text: "The distinction between retrying and recovering was helpful.",
              actions: <Status tone="info">Pinned comment</Status>,
            }}
            replies={[
              {
                id: "reply",
                name: "Abhishek Kumar",
                initials: "AK",
                timeLabel: "November 30 · Illustrative reply",
                text: "A retry is only useful when the work can be safely repeated.",
                author: true,
              },
            ]}
          />
          {state === "pending" && (
            <CommentThread
              comment={{
                name: "Example reader",
                initials: "ER",
                timeLabel: "Illustrative first comment",
                text: "What do you monitor first when work backs up?",
                ownPending: true,
              }}
            />
          )}
        </>
      )}
    </section>
  );
}

export function Reading({
  article,
  discussion,
}: {
  article: ArticleSummary;
  discussion?: string;
}) {
  const long = article.slug === "quiet-systems";
  const related = articles.find((item) => item.slug !== article.slug);
  return (
    <article className="mx-auto grid min-w-0 max-w-[var(--article-width)] grid-cols-1 gap-7 [overflow-wrap:anywhere] sm:gap-9">
      <header className="mx-auto grid w-full max-w-[var(--reading-width)] gap-4">
        <Breadcrumb
          items={[
            { href: "/articles", label: "Articles" },
            {
              href: `/articles?topic=${encodeURIComponent(article.topic)}`,
              label: article.topic,
            },
            { label: article.title },
          ]}
        />
        <p className="ds-meta">
          {long ? "Quiet systems notes · Part 1 · " : ""}
          {article.topic}
        </p>
        <h1 className="ds-article-title">{article.title}</h1>
        {article.excerpt && (
          <p className="ds-prose text-muted-foreground">{article.excerpt}</p>
        )}
        <Identity name="Abhishek Kumar" initials="AK" detail="Author" />
        <ArticleMetadata
          date={article.date}
          dateIso={article.dateIso}
          minutes={article.minutes}
        />
        <EngagementBar>
          <Button variant="ghost" disabled>
            <Bookmark aria-hidden="true" /> Save
          </Button>
          <Button variant="ghost" disabled>
            <Heart aria-hidden="true" /> Like
          </Button>
          <Link href="#discussion">Discussion</Link>
        </EngagementBar>
        <p className="ds-caption">
          Illustrative article. Saving and liking are unavailable.
        </p>
      </header>
      {article.cover && (
        <Image
          className="mx-auto h-auto w-full max-w-4xl rounded-lg"
          src={article.cover}
          sizes="(max-width: 960px) 100vw, 896px"
          alt=""
        />
      )}
      <div className="mx-auto grid w-full min-w-0 max-w-[var(--reading-width)] grid-cols-1 gap-8">
        {long && <Contents items={sections} />}
        <EditorialProse>
          {long ? (
            <>
              <p>
                Reliable systems are often uneventful. They give operators
                enough information to decide what to do when a dependency slows
                down or a queue grows unexpectedly.
              </p>
              <h2
                id="boundaries"
                className="ds-editorial-heading scroll-mt-[var(--header-height)]"
              >
                Start with clear boundaries
              </h2>
              <p>
                Set a maximum amount of in-flight work. A named{" "}
                <code>queueLimit</code> makes that tradeoff explicit. The{" "}
                <Link href="/articles/small-notebooks">companion essay</Link>{" "}
                approaches the same idea from writing practice.
              </p>
              <ul>
                <li>Bound the queue to a size you can drain.</li>
                <li>Give each operation a deadline.</li>
                <li>Choose a retry budget and measure it.</li>
              </ul>
              <Quote>
                Recovery should be understandable while the system is under
                pressure.
              </Quote>
              <CodeBlock label="JavaScript queue settings">
                {
                  "const settings = { queueLimit: 128, deadlineMs: 2000, retryBudget: 2 };\nconst ready = queue.depth < settings.queueLimit;"
                }
              </CodeBlock>
              <h2
                id="recovery"
                className="ds-editorial-heading scroll-mt-[var(--header-height)]"
              >
                Make recovery visible
              </h2>
              <p>
                Observe what the service accepts, what it defers, and which
                requests ultimately succeed. That gives you a practical starting
                point for tuning.
              </p>
              <Table label="Recovery signals">
                <thead>
                  <tr>
                    <TableHeading>Signal</TableHeading>
                    <TableHeading>What to check</TableHeading>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <TableCell>Queue depth</TableCell>
                    <TableCell>
                      Whether work drains after a traffic peak
                    </TableCell>
                  </tr>
                  <tr>
                    <TableCell>Deadlines</TableCell>
                    <TableCell>Whether requests fail within budget</TableCell>
                  </tr>
                </tbody>
              </Table>
              {article.cover && (
                <EditorialFigure
                  src={article.cover}
                  alt=""
                  caption="An illustrative image used for the editorial figure specimen."
                />
              )}
            </>
          ) : article.slug === "small-notebooks" ? (
            <>
              <p>
                A small notebook encourages you to write down one useful
                observation while it is still fresh.
              </p>
              <p>
                Try recording the decision you made, the evidence you had, and a
                question worth returning to.
              </p>
            </>
          ) : (
            <>
              <p>
                A checklist is most helpful when it names an observable result.
                For a recurring review, write down the one condition you expect
                to hold when the job is done.
              </p>
              <p>
                Keep the list short, and revise it when a real failure shows
                which check was missing.
              </p>
            </>
          )}
        </EditorialProse>
        <div className="flex flex-wrap gap-2">
          <TopicLink
            href={`/articles?topic=${encodeURIComponent(article.topic)}`}
          >
            {article.topic}
          </TopicLink>
        </div>
        <section className="grid gap-3 border-t border-border pt-5">
          <h2 className="ds-editorial-heading">About the author</h2>
          <Identity
            name="Abhishek Kumar"
            initials="AK"
            detail="Independent writer and publisher of Blogsy"
          />
        </section>
        {related && (
          <section className="grid gap-3">
            <h2 className="ds-editorial-heading">Related reading</h2>
            <StoryCard article={related} />
          </section>
        )}
        <Discussion state={discussion} />
      </div>
    </article>
  );
}
