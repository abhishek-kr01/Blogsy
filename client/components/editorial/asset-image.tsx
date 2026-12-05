"use client";
import Image from "next/image";
import { Node } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { MediaPicker, privateImage } from "./media-library";

function AssetImageView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: NodeViewProps) {
  const { assetId, alt, caption } = node.attrs as {
    assetId: string;
    alt: string;
    caption: string;
  };
  return (
    <NodeViewWrapper
      as="figure"
      className="article-image"
      contentEditable={false}
    >
      <Image
        unoptimized
        src={privateImage(assetId)}
        width={960}
        height={600}
        alt={alt}
        className="h-auto max-h-[30rem] w-full rounded-md object-contain"
      />
      {caption && <figcaption className="ds-caption">{caption}</figcaption>}
      {selected && (
        <MediaPicker
          label="Replace or edit image"
          current={assetId}
          onSelect={(value) => updateAttributes(value)}
          onRemove={deleteNode}
        />
      )}
    </NodeViewWrapper>
  );
}

export const AssetImage = Node.create({
  name: "assetImage",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes: () => ({
    assetId: { default: null },
    alt: { default: "" },
    caption: { default: "" },
  }),
  parseHTML: () => [
    {
      tag: "figure[data-blogsy-asset]",
      getAttrs: (element) => {
        const id = element.getAttribute("data-blogsy-asset") ?? "";
        return /^[a-f0-9]{24}$/.test(id)
          ? {
              assetId: id,
              alt: element.getAttribute("data-alt") ?? "",
              caption: element.getAttribute("data-caption") ?? "",
            }
          : false;
      },
    },
  ],
  renderHTML: ({ node }) => [
    "figure",
    {
      "data-blogsy-asset": node.attrs.assetId,
      "data-alt": node.attrs.alt,
      "data-caption": node.attrs.caption,
    },
    ["span", {}, "Article image"],
  ],
  addNodeView: () => ReactNodeViewRenderer(AssetImageView),
});
