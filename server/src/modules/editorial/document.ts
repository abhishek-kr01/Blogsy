import type { EditorialNode } from "@blogsy/shared";
import { AccountError } from "../auth/account.ts";
import { slugify } from "@blogsy/shared";

const fail = (): never => {
  throw new AccountError(
    422,
    "INVALID_DOCUMENT",
    "The draft contains unsupported or oversized editor content.",
  );
};
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c]!,
  );
const blocks = [
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "blockquote",
  "codeBlock",
  "table",
  "callout",
  "horizontalRule",
  "assetImage",
];
const inline = ["text", "hardBreak"];
const markTags: Record<string, string> = {
  bold: "strong",
  italic: "em",
  underline: "u",
  strike: "s",
  code: "code",
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return fail();
  return value as Record<string, unknown>;
}
function only(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).some((key) => !keys.includes(key))) fail();
}
function href(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    /[\s\\]|\p{Cc}/u.test(value)
  )
    return fail();
  if (/^\/(?![/\\])|^#/.test(value)) return value;
  if (!/^https?:\/\/|^mailto:/i.test(value)) return fail();
  try {
    const parsed = new URL(value);
    if (
      parsed.username ||
      parsed.password ||
      (parsed.protocol === "mailto:" && !parsed.pathname)
    )
      return fail();
  } catch {
    return fail();
  }
  return value;
}

export function renderDocument(
  input: unknown,
  imageDelivery: boolean | ((id: string) => string) = false,
) {
  const headings: { id: string; text: string; level: number }[] = [];
  const imageIds: string[] = [];
  const anchors = new Set<string>();
  let nodes = 0;
  let textLength = 0;

  function render(
    value: unknown,
    allowed: string[],
    depth: number,
  ): { html: string; plain: string } {
    if (++nodes > 10_000 || depth > 16) return fail();
    const node = record(value);
    only(node, ["type", "attrs", "content", "marks", "text"]);
    const type = node.type;
    if (typeof type !== "string" || !allowed.includes(type)) return fail();
    const attrs = node.attrs === undefined ? {} : record(node.attrs);
    if (type === "text" || type === "hardBreak") {
      only(attrs, []);
      if (
        node.content !== undefined ||
        (type === "text"
          ? typeof node.text !== "string" || !node.text
          : node.text !== undefined)
      )
        return fail();
      const plain = type === "hardBreak" ? "\n" : (node.text as string);
      if ((textLength += plain.length) > 300_000) return fail();
      let html = type === "hardBreak" ? "<br>" : escape(plain);
      const marks = node.marks === undefined ? [] : node.marks;
      if (!Array.isArray(marks) || marks.length > 6) return fail();
      const seen = new Set<string>();
      for (const raw of marks) {
        const mark = record(raw);
        only(mark, ["type", "attrs"]);
        if (typeof mark.type !== "string" || seen.has(mark.type)) return fail();
        seen.add(mark.type);
        const attributes = mark.attrs === undefined ? {} : record(mark.attrs);
        if (mark.type === "link") {
          only(attributes, ["href", "target", "rel", "class", "title"]);
          if (
            (attributes.target != null && attributes.target !== "_blank") ||
            (attributes.rel != null &&
              attributes.rel !== "noopener noreferrer nofollow") ||
            attributes.class != null ||
            attributes.title != null
          )
            return fail();
          html =
            '<a href="' +
            escape(href(attributes.href)) +
            '" rel="noopener noreferrer">' +
            html +
            "</a>";
        } else {
          only(attributes, []);
          if (!Object.hasOwn(markTags, mark.type)) return fail();
          const tag = markTags[mark.type];
          html = "<" + tag + ">" + html + "</" + tag + ">";
        }
      }
      if (allowed.length === 1 && marks.length) return fail();
      return { html, plain };
    }
    if (node.marks !== undefined || node.text !== undefined) return fail();
    const items = node.content === undefined ? [] : node.content;
    if (!Array.isArray(items)) return fail();
    let children = blocks;
    let join = "\n";
    let tag = type;
    let options = "";
    switch (type) {
      case "assetImage": {
        only(attrs, ["assetId", "alt", "caption"]);
        const { assetId, alt, caption } = attrs;
        if (
          items.length ||
          typeof assetId !== "string" ||
          !/^[a-f0-9]{24}$/.test(assetId) ||
          typeof alt !== "string" ||
          alt.length > 300 ||
          typeof caption !== "string" ||
          caption.length > 600 ||
          imageIds.length >= 40
        )
          return fail();
        imageIds.push(assetId);
        // Neutral stored render artifacts carry asset IDs. Only authorized preview emits private URLs.
        const src = imageDelivery
          ? ' src="' +
            (typeof imageDelivery === "function"
              ? escape(imageDelivery(assetId))
              : "/api/v1/admin/media/" + assetId + "/private") +
            '"'
          : "";
        const html =
          '<figure class="article-image"><img' +
          src +
          ' data-asset-id="' +
          assetId +
          '" alt="' +
          escape(alt) +
          '" loading="lazy" decoding="async">' +
          (caption ? "<figcaption>" + escape(caption) + "</figcaption>" : "") +
          "</figure>";
        return { html, plain: caption };
      }
      case "horizontalRule":
        only(attrs, []);
        if (items.length) return fail();
        return { html: "<hr>", plain: "\n" };
      case "paragraph":
      case "heading":
        only(attrs, type === "heading" ? ["level"] : []);
        children = inline;
        join = "";
        tag = "p";
        break;
      case "bulletList":
      case "orderedList":
        only(attrs, type === "orderedList" ? ["start", "type"] : []);
        if (attrs.type != null) {
          if (
            typeof attrs.type !== "string" ||
            !["1", "a", "A", "i", "I"].includes(attrs.type)
          )
            return fail();
          options = ' type="' + attrs.type + '"';
        }
        if (attrs.start !== undefined) {
          if (
            typeof attrs.start !== "number" ||
            !Number.isSafeInteger(attrs.start) ||
            attrs.start < 1 ||
            attrs.start > 100000
          )
            return fail();
          if (attrs.start !== 1) options += ' start="' + attrs.start + '"';
        }
        children = ["listItem"];
        tag = type === "orderedList" ? "ol" : "ul";
        if (!items.length) return fail();
        break;
      case "listItem":
        only(attrs, []);
        if (!items.length || record(items[0]).type !== "paragraph")
          return fail();
        tag = "li";
        break;
      case "codeBlock":
        only(attrs, ["language"]);
        if (
          attrs.language != null &&
          (typeof attrs.language !== "string" ||
            !/^[a-z0-9_+-]{1,30}$/i.test(attrs.language))
        )
          return fail();
        children = ["text"];
        join = "";
        tag = "pre";
        break;
      case "table": {
        only(attrs, []);
        if (items.length < 1 || items.length > 30) return fail();
        const width = (record(items[0]).content as unknown[] | undefined)
          ?.length;
        if (
          !width ||
          width > 12 ||
          items.some(
            (row) =>
              !Array.isArray(record(row).content) ||
              (record(row).content as unknown[]).length !== width,
          )
        )
          return fail();
        children = ["tableRow"];
        break;
      }
      case "tableRow":
        only(attrs, []);
        children = ["tableHeader", "tableCell"];
        tag = "tr";
        join = "\t";
        break;
      case "tableCell":
      case "tableHeader":
        only(attrs, ["rowspan", "colspan", "colwidth", "align"]);
        if (
          (attrs.rowspan ?? 1) !== 1 ||
          (attrs.colspan ?? 1) !== 1 ||
          attrs.colwidth != null ||
          attrs.align != null ||
          !items.length
        )
          return fail();
        tag = type === "tableHeader" ? "th" : "td";
        break;
      case "callout":
        only(attrs, []);
        tag = "aside";
        options = ' class="article-callout"';
        if (!items.length) return fail();
        break;
      default:
        only(attrs, []);
        if (!items.length) return fail();
    }

    const rendered = items.map((item) => render(item, children, depth + 1));
    const html = rendered.map((item) => item.html).join("");
    const plain = rendered.map((item) => item.plain).join(join);
    if (type === "heading") {
      const level = attrs.level;
      if (level !== 2 && level !== 3 && level !== 4) return fail();
      tag = "h" + level;
      const label = plain.trim().slice(0, 200);
      const base = slugify(label) || "section";
      let anchor = base;
      for (let suffix = 2; anchors.has(anchor); suffix++)
        anchor = base + "-" + suffix;
      anchors.add(anchor);
      headings.push({ id: anchor, text: label, level });
      options = ' id="' + anchor + '"';
    }
    if (type === "doc") return { html, plain };
    return {
      html:
        "<" +
        tag +
        options +
        ">" +
        (type === "codeBlock" ? "<code>" + html + "</code>" : html) +
        "</" +
        tag +
        ">",
      plain,
    };
  }

  const rendered = render(input, ["doc"], 0);
  if (
    Buffer.byteLength(JSON.stringify(input)) > 524288 ||
    Buffer.byteLength(rendered.html) > 1048576
  )
    return fail();
  const plainText = rendered.plain.trim();
  const words = plainText ? plainText.split(/\s+/u).length : 0;
  return {
    editorJson: input as EditorialNode,
    sanitizedHtml: rendered.html,
    plainText,
    headings,
    imageIds,
    readingMinutes: Math.ceil(words / 220),
  };
}
