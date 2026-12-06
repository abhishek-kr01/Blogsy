import {
  Foundation,
  Controls,
  Editorial,
  Navigation,
} from "./visual-specimens";
import { Data, Feedback, Community, Workspace } from "./interaction-specimens";

const boards = [
  ["DS-01", "Brand and foundations", Foundation],
  ["DS-02", "Controls and forms", Controls],
  ["DS-03", "Editorial and reading", Editorial],
  ["DS-04", "Navigation", Navigation],
  ["DS-05", "Tables, filters and metrics", Data],
  ["DS-06", "Overlays and feedback", Feedback],
  ["DS-07", "Community, library and notifications", Community],
  ["DS-08", "Editor, media and publishing", Workspace],
] as const;

export function DesignShowcase() {
  return (
    <div className="design-showcase ds-container grid gap-10 pb-10 sm:gap-14">
      <div className="grid gap-3 border-b border-border pb-6">
        <p className="ds-label text-primary">Local development</p>
        <h1 className="ds-masthead">Blogsy design system</h1>
        <p className="ds-support">
          Component specimens with illustrative content. Use the Theme control
          to compare appearances.
        </p>
        <nav aria-label="Design boards">
          <ul className="mt-2 flex flex-wrap gap-x-4">
            {boards.map(([id, title]) => (
              <li key={id}>
                <a
                  className="ds-control ds-label inline-flex items-center"
                  href={"#" + id}
                  aria-label={id + " " + title}
                >
                  {id}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {boards.map(([id, title, Board]) => (
        <section
          key={id}
          id={id}
          aria-labelledby={id + "-title"}
          className="grid min-w-0 scroll-mt-6 gap-5"
        >
          <header className="grid gap-1">
            <p className="ds-meta">{id}</p>
            <h2 id={id + "-title"} className="ds-editorial-heading">
              {title}
            </h2>
          </header>
          <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
            <Board />
          </div>
        </section>
      ))}
    </div>
  );
}
