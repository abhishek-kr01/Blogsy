import { describe, expect, it } from "vitest";
import { renderDocument } from "../../src/modules/editorial/document.ts";

const text = (value: string) => ({ type: "text", text: value });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const heading = (value: string) => ({
  type: "heading",
  attrs: { level: 2 },
  content: [text(value)],
});
const render = (...content: unknown[]) =>
  renderDocument({ type: "doc", content });

describe("the editorial document schema", () => {
  it("renders safe deterministic markup, escape sequences and unique heading anchors", () => {
    const source = [
      heading("Hello"),
      heading("Hello"),
      heading("Hello 2"),
      paragraph(text("Three more words")),
      { type: "codeBlock", content: [text("<script>bad()</script>")] },
    ];
    const result = render(...source);
    expect(result).toEqual(render(...source));
    expect(result.headings.map((item) => item.id)).toEqual([
      "hello",
      "hello-2",
      "hello-2-2",
    ]);
    expect(result.sanitizedHtml).toContain(
      "<pre><code>&lt;script&gt;bad()&lt;/script&gt;</code></pre>",
    );
    expect(result.plainText).toContain("Three more words");
    expect(result.readingMinutes).toBe(1);
    expect(render(paragraph(text("word ".repeat(221)))).readingMinutes).toBe(2);
    expect(
      render(
        paragraph(
          text("Line"),
          { type: "hardBreak", marks: [{ type: "bold" }] },
          text("Break"),
        ),
      ).sanitizedHtml,
    ).toBe("<p>Line<strong><br></strong>Break</p>");
  });

  it("supports nested lists, links, callouts and bounded tables", () => {
    const result = render(
      {
        type: "callout",
        content: [
          paragraph({
            ...text("Open article"),
            marks: [
              { type: "link", attrs: { href: "/articles" } },
              { type: "underline" },
            ],
          }),
        ],
      },
      {
        type: "orderedList",
        attrs: { start: 2 },
        content: [{ type: "listItem", content: [paragraph(text("First"))] }],
      },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              { type: "tableHeader", content: [paragraph(text("Column"))] },
            ],
          },
        ],
      },
    );
    expect(result.sanitizedHtml).toContain("<aside");
    expect(result.sanitizedHtml).toContain('href="/articles"');
    expect(result.sanitizedHtml).toContain('<ol start="2">');
    expect(result.sanitizedHtml).toContain(
      "<table><tr><th><p>Column</p></th></tr></table>",
    );
  });

  it("rejects unsupported and oversized content", () => {
    const invalid = [
      { type: "iframe" },
      { type: "script" },
      { type: "paragraph", attrs: { onclick: "no" } },
      { type: "heading", attrs: { level: 1 }, content: [text("Invalid")] },
      paragraph({ ...text("bad"), marks: [{ type: "style" }] }),
      ...[
        "javascript:alert(1)",
        "data:text/html,no",
        "//example.test",
        "/\\example.test",
      ].map((href) =>
        paragraph({
          ...text("bad"),
          marks: [{ type: "link", attrs: { href } }],
        }),
      ),
      { type: "table", content: [{ type: "tableRow", content: [] }] },
      Array.from({ length: 24 }).reduce<unknown>(
        (content) => ({ type: "blockquote", content: [content] }),
        paragraph(text("deep")),
      ),
      paragraph(text("a".repeat(300_001))),
    ];
    for (const candidate of invalid)
      expect(() => render(candidate)).toThrow(/unsupported or oversized/);
  });
});
