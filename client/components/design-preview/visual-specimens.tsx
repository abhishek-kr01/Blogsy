import { Bookmark } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import {
  Choice,
  ChoiceGroup,
  ComboInput,
  Field,
  Input,
  SearchInput,
  Select,
  Textarea,
} from "@/components/ui/fields";
import { PasswordInput } from "@/components/ui/password-input";
import {
  ArticleCard,
  ArticleMetadata,
  SeriesCard,
  TopicLink,
} from "@/components/editorial/article-card";
import {
  CodeBlock,
  Contents,
  EditorialCallout,
  EditorialFigure,
  EditorialProse,
  EngagementBar,
  Quote,
  ReadingProgress,
} from "@/components/editorial/reading";
import { Breadcrumb, NavLink } from "@/components/shared/navigation";
import { Identity } from "@/components/shared/community";
import { Tabs } from "@/components/ui/tabs";
import { Table, TableCell, TableHeading } from "@/components/ui/data";
import sampleCover from "@/src/assets/blog_pic_9.png";
import { NavigationOverlays } from "./interaction-specimens";
import { Specimen } from "./specimen";

export function Foundation() {
  return (
    <>
      <Specimen title="Color and spacing">
        <p
          aria-label="Blogsy"
          className="text-4xl font-semibold tracking-tight"
        >
          blogsy
          <span aria-hidden="true" className="text-primary">
            .
          </span>
        </p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Canvas", "bg-background text-foreground"],
            ["Surface", "bg-card text-foreground"],
            ["Elevated", "bg-popover text-foreground"],
            ["Primary", "bg-primary text-primary-foreground"],
            ["Selected", "bg-accent text-accent-foreground"],
            ["Muted", "bg-muted text-muted-foreground"],
          ].map(([name, style]) => (
            <li
              key={name}
              className={
                "ds-label rounded-md border border-border p-3 " + style
              }
            >
              {name}
            </li>
          ))}
        </ul>
        <ul
          aria-label="Spacing in pixels"
          className="flex flex-wrap items-end gap-3"
        >
          {[4, 8, 16, 24, 32, 48].map((size) => (
            <li key={size} className="ds-meta grid justify-items-center gap-1">
              <span
                aria-hidden="true"
                className="rounded-sm bg-primary"
                style={{ width: size, height: 10 }}
              />
              {size}
            </li>
          ))}
        </ul>
      </Specimen>
      <Specimen title="Typography">
        <p className="ds-article-title">Unhurried reading</p>
        <p className="ds-editorial-subheading">Editorial section</p>
        <p className="ds-prose">
          Source Serif 4 for sustained reading and comfortable measure.
        </p>
        <p className="ds-studio-title">Studio heading</p>
        <p className="ds-ui">Geist for labels, controls and interface text.</p>
        <p className="ds-code">Geist Mono · npm ci</p>
        <p className="ds-meta ds-numeric">Updated 4 December · 12 min read</p>
      </Specimen>
    </>
  );
}

export function Controls() {
  return (
    <>
      <Specimen title="Buttons and fields">
        <div className="flex flex-wrap gap-2">
          <Button>Continue</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="destructive">Delete draft</Button>
          <Button loading>Saving draft</Button>
          <Button disabled>Disabled</Button>
        </div>
        <Field
          id="sample-title"
          label="Article title"
          hint="Use a clear title."
          error="Enter an article title."
        >
          <Input
            id="sample-title"
            required
            aria-invalid="true"
            aria-describedby="sample-title-hint sample-title-error"
          />
        </Field>
        <Field id="sample-password" label="Password">
          <PasswordInput id="sample-password" autoComplete="current-password" />
        </Field>
        <Field id="sample-search" label="Search archive">
          <SearchInput id="sample-search" />
        </Field>
        <Field id="sample-slug" label="Read-only slug">
          <Input id="sample-slug" readOnly value="illustrative-draft" />
        </Field>
      </Specimen>
      <Specimen title="Selection and scheduling">
        <ChoiceGroup legend="Topics">
          <Choice defaultChecked>Design</Choice>
          <Choice>Engineering</Choice>
          <Choice disabled>Archived</Choice>
        </ChoiceGroup>
        <ChoiceGroup legend="Edition">
          <Choice type="radio" name="edition" defaultChecked>
            Weekly
          </Choice>
          <Choice type="radio" name="edition">
            Monthly
          </Choice>
        </ChoiceGroup>
        <Choice type="switch">Email updates</Choice>
        <Field id="sample-role" label="Category">
          <Select id="sample-role">
            <option>Design</option>
            <option>Engineering</option>
          </Select>
        </Field>
        <Field id="sample-series" label="Series">
          <ComboInput
            id="sample-series"
            options={["Quiet software", "Readable interfaces"]}
          />
        </Field>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field id="sample-date" label="Date">
            <Input id="sample-date" type="date" />
          </Field>
          <Field id="sample-time" label="Time">
            <Input id="sample-time" type="time" />
          </Field>
        </div>
        <Field id="sample-excerpt" label="Excerpt">
          <Textarea id="sample-excerpt" />
        </Field>
      </Specimen>
    </>
  );
}

const title = "Notes on quiet software";
const cover = {
  src: sampleCover,
  alt: "Hands sketching an interface on a tablet",
};
const metadata = (
  <ArticleMetadata date="4 December 2026" dateIso="2026-12-04" minutes={8} />
);

export function Editorial() {
  return (
    <>
      <Specimen title="Article and series cards">
        <ArticleCard
          href="#specimen-article"
          title={title}
          metadata={metadata}
          variant="featured"
          cover={cover}
        />
        <ArticleCard
          href="#specimen-article"
          title="A wider reading measure"
          variant="standard"
          metadata={metadata}
        />
        <ArticleCard
          href="#specimen-article"
          title="Writing with space"
          variant="horizontal"
          cover={cover}
          metadata={metadata}
        />
        <ArticleCard
          href="#specimen-article"
          title="Calmer editing tools"
          variant="compact"
          cover={cover}
        />
        <ArticleCard
          href="#specimen-article"
          title="A short editorial note"
          variant="text"
          topic={<TopicLink href="#specimen-article">Design</TopicLink>}
        />
        <SeriesCard
          href="#specimen-article"
          title="The reading room"
          description="A specimen series."
          count={3}
        />
      </Specimen>
      <Specimen title="Reading blocks">
        <Contents
          items={[
            { id: "specimen-article", label: "Quiet software", active: true },
          ]}
        />
        <ReadingProgress value={35} />
        <Identity initials="AB" name="Illustrative author" />
        <EditorialProse>
          <h4 id="specimen-article" className="ds-editorial-subheading">
            Quiet software
          </h4>
          <p>
            Good reading interfaces make enough room for a paragraph to breathe.
            On smaller screens the same text keeps a generous line height.
          </p>
          <Quote source="Illustrative quotation">
            Attention is easiest to keep when the interface gives it room.
          </Quote>
          <CodeBlock label="Illustrative command">npm run build</CodeBlock>
          <EditorialFigure
            src={sampleCover}
            alt="Hands sketching an interface on a tablet"
            caption="Local asset used for the caption specimen."
          />
          <EditorialCallout type="tip" title="Reading note">
            A caption can provide context for the image.
          </EditorialCallout>
        </EditorialProse>
        <Table label="Reading scale">
          <thead>
            <tr>
              <TableHeading>Viewport</TableHeading>
              <TableHeading>Text size</TableHeading>
            </tr>
          </thead>
          <tbody>
            <tr>
              <TableCell>Mobile</TableCell>
              <TableCell>18 px</TableCell>
            </tr>
            <tr>
              <TableCell>Desktop</TableCell>
              <TableCell>19 px</TableCell>
            </tr>
          </tbody>
        </Table>
        <EngagementBar>
          <IconButton label="Bookmark article" variant="outline">
            <Bookmark aria-hidden="true" />
          </IconButton>
        </EngagementBar>
      </Specimen>
    </>
  );
}

export function Navigation() {
  return (
    <>
      <Specimen title="Links and breadcrumbs">
        <Breadcrumb
          items={[
            { href: "#DS-04", label: "Library" },
            { label: "Saved articles" },
          ]}
        />
        <nav aria-label="Library specimen" className="flex flex-wrap gap-2">
          <NavLink href="#DS-04" active>
            Saved
          </NavLink>
          <NavLink href="#DS-07">Discussions</NavLink>
        </nav>
        <Tabs
          label="Library views"
          items={[
            { id: "saved", label: "Saved", content: "Your saved articles." },
            {
              id: "history",
              label: "History",
              content: "Reading history settings.",
            },
          ]}
        />
      </Specimen>
      <NavigationOverlays />
    </>
  );
}
