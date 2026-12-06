import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleList } from "@/components/editorial/article-management";
import { currentOwner } from "@/lib/current-owner";

export default async function Publishing() {
  if (
    process.env.NODE_ENV === "development" &&
    process.env.BLOGSY_ADMIN_ENABLED !== "1"
  ) {
    return (
      <div className="grid max-w-3xl gap-4">
        <h1 className="ds-studio-title">Publishing</h1>
        <p className="ds-support">
          Layout preview. No drafts or published articles are loaded.
        </p>
        <nav
          aria-label="Editor previews"
          className="grid justify-items-start gap-2"
        >
          <Link className="ds-label py-2" href="/studio/articles/new">
            New article layout
          </Link>
          <Link
            className="ds-label py-2"
            href="/studio/articles/layout-example/edit"
          >
            Edit article layout
          </Link>
        </nav>
      </div>
    );
  }
  if (!(await currentOwner())) notFound();
  return <ArticleList />;
}
