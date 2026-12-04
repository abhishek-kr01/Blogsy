import Link from "next/link";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { CollectionLoading } from "./discovery";

const groups = [
  {
    title: "Publication",
    links: [
      ["Populated homepage", "/?specimen=populated"],
      ["Fresh homepage", "/"],
      ["Articles", "/articles"],
      ["Empty articles", "/articles?specimen=empty"],
      ["Loading articles", "/articles?specimen=loading"],
      ["Article retrieval failure", "/articles?specimen=error"],
      ["Search prompt", "/search"],
      ["Search without results", "/search?q=unmatched"],
      ["Long article", "/articles/quiet-systems"],
      ["Short article without a cover", "/articles/small-notebooks"],
      ["Missing article", "/articles/missing"],
      ["Reader discussion", "/articles/quiet-systems?discussion=reader"],
      ["Pending comment", "/articles/quiet-systems?discussion=pending"],
      ["Empty discussion", "/articles/quiet-systems?discussion=empty"],
      ["Closed discussion", "/articles/quiet-systems?discussion=closed"],
    ],
  },
  {
    title: "Reader and administrator identity",
    links: [
      ["Reader sign-in", "/sign-in"],
      ["Sign-in failure", "/sign-in?specimen=failure"],
      ["Sign-in loading", "/sign-in?specimen=loading"],
      ["Reader registration", "/sign-up"],
      ["Verification pending", "/sign-up?specimen=pending"],
      ["Studio sign-in", "/studio/sign-in"],
      ["Studio credential failure", "/studio/sign-in?specimen=failure"],
      ["Studio sign-in loading", "/studio/sign-in?specimen=loading"],
      ["MFA code entry", "/studio/mfa"],
      ["Invalid MFA code", "/studio/mfa?specimen=failure"],
      ["MFA loading", "/studio/mfa?specimen=loading"],
      ["Expired MFA challenge", "/studio/mfa?specimen=expired"],
      ["Recovery code", "/studio/mfa?specimen=recovery"],
    ],
  },
  {
    title: "Workspaces",
    links: [
      ["My Library", "/my-library"],
      ["Saved articles", "/my-library/saved"],
      ["Empty library", "/my-library/saved?specimen=empty"],
      ["Unavailable saved article", "/my-library/saved?specimen=unavailable"],
      ["Loading saved articles", "/my-library/saved?specimen=loading"],
      ["Library retrieval failure", "/my-library/saved?specimen=error"],
      ["Fresh Studio overview", "/studio"],
      ["Populated Studio overview", "/studio?specimen=populated"],
      ["New article", "/studio/articles/new"],
      ["Editing an article", "/studio/articles/layout-example/edit"],
      ["Saving draft", "/studio/articles/layout-example/edit?specimen=saving"],
      ["Saved draft", "/studio/articles/layout-example/edit?specimen=saved"],
      [
        "Published article with draft edits",
        "/studio/articles/layout-example/edit?specimen=published",
      ],
      ["Private preview", "/studio/articles/layout-example/preview"],
    ],
  },
] as const;

export function ExperienceSpecimens() {
  return (
    <>
      <h1 className="ds-masthead">Experience specimens</h1>
      <p className="ds-support">
        Development only. Articles, account states, and workspace activity shown
        here are illustrative.
      </p>
      <div className="grid gap-5 md:grid-cols-3">
        {groups.map(({ title, links }) => (
          <section
            key={title}
            className="grid content-start gap-3 rounded-lg border border-border bg-card p-5"
          >
            <h2 className="ds-editorial-heading">{title}</h2>
            <ul className="grid gap-1">
              {links.map(([label, href]) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="ds-control inline-flex items-center"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="grid max-w-[var(--reading-width)] gap-3">
        <h2 className="ds-editorial-heading">Shared application states</h2>
        <Alert tone="warning" title="Restricted access">
          This illustrative workspace requires additional permissions.
        </Alert>
        <Alert tone="warning" title="Session expired">
          Sign in again to continue in this example.
        </Alert>
        <Alert tone="error" title="Connection unavailable">
          The illustrative request could not reach the service.
        </Alert>
        <CollectionLoading label="Loading example content" />
        <EmptyState title="Nothing to show yet">
          This is an empty view specimen.
        </EmptyState>
      </section>
    </>
  );
}
